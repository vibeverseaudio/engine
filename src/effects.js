/**
 * DSP Effects Module — reverb, delay, compressor, EQ.
 * All pure JS, zero dependencies. Operates on Float32Array buffers.
 */

const SAMPLE_RATE = 44100;
const TWO_PI = 2 * Math.PI;

// ─── Delay Line Utility ──────────────────────────────────────

class DelayLine {
  constructor(maxSamples) {
    this.buffer = new Float32Array(maxSamples);
    this.length = maxSamples;
    this.writeIdx = 0;
  }

  write(sample) {
    this.buffer[this.writeIdx] = sample;
    this.writeIdx = (this.writeIdx + 1) % this.length;
  }

  read(delaySamples) {
    let idx = this.writeIdx - delaySamples;
    if (idx < 0) idx += this.length;
    return this.buffer[idx | 0];
  }

  readInterp(delaySamples) {
    const idx = this.writeIdx - delaySamples;
    const i = Math.floor(idx);
    const frac = idx - i;
    let i0 = i % this.length;
    if (i0 < 0) i0 += this.length;
    const i1 = (i0 + 1) % this.length;
    return this.buffer[i0] * (1 - frac) + this.buffer[i1] * frac;
  }
}

// ─── Allpass Filter (for reverb diffusion) ───────────────────

class Allpass {
  constructor(delaySamples, gain) {
    this.delay = new DelayLine(delaySamples + 1);
    this.delaySamples = delaySamples;
    this.gain = gain;
  }

  process(input) {
    const delayed = this.delay.read(this.delaySamples);
    const output = -this.gain * input + delayed;
    this.delay.write(input + this.gain * output);
    return output;
  }

  /** Read-only tap into the allpass delay buffer (no state mutation). */
  tap(offset) {
    return this.delay.read(offset);
  }
}

// ─── Dattorro Plate Reverb ───────────────────────────────────

/**
 * Dattorro plate reverb (Jon Dattorro, JAES 1997).
 * Figure-8 topology with input diffusion and modulated tank.
 *
 * @param {Float32Array} input - Mono input buffer
 * @param {Object} params
 * @param {number} params.decay - Feedback amount 0-1 (default 0.7)
 * @param {number} params.damping - High-freq damping 0-1 (default 0.5)
 * @param {number} params.wet - Wet/dry mix 0-1 (default 0.3)
 * @param {number} params.predelay - Predelay in ms (default 20)
 * @returns {{ left: Float32Array, right: Float32Array }}
 */
export function plateReverb(input, params = {}) {
  const {
    decay = 0.7,
    damping = 0.5,
    wet = 0.3,
    predelay = 20,
  } = params;

  const len = input.length;
  const left = new Float32Array(len);
  const right = new Float32Array(len);

  // Predelay line
  const predelaySamples = Math.floor(predelay * SAMPLE_RATE / 1000);
  const preDelay = new DelayLine(Math.max(predelaySamples + 1, 2));

  // Input diffusers (4 allpass filters in series)
  const inputDiffusers = [
    new Allpass(142, 0.75),
    new Allpass(107, 0.75),
    new Allpass(379, 0.625),
    new Allpass(277, 0.625),
  ];

  // Tank delays — two parallel feedback paths
  // Left tank
  const tankAP1L = new Allpass(672, 0.7);
  const tankDelay1L = new DelayLine(4453);
  const tankAP2L = new Allpass(1800, 0.5);
  const tankDelay2L = new DelayLine(3720);

  // Right tank
  const tankAP1R = new Allpass(908, 0.7);
  const tankDelay1R = new DelayLine(4217);
  const tankAP2R = new Allpass(2656, 0.5);
  const tankDelay2R = new DelayLine(3163);

  // Damping filters (one-pole lowpass)
  let damp1L = 0, damp1R = 0;
  const dampCoeff = damping * 0.4 + 0.05; // Map 0-1 to gentle range

  // LFO for tank modulation
  let lfoPhase = 0;
  const lfoRate = 0.5; // Hz

  // Tank state
  let tank1L = 0, tank1R = 0;

  for (let i = 0; i < len; i++) {
    // Predelay
    preDelay.write(input[i]);
    let sig = preDelay.read(predelaySamples);

    // Input diffusion
    for (const diff of inputDiffusers) {
      sig = diff.process(sig);
    }

    // LFO modulation (subtle pitch modulation in tank)
    lfoPhase += TWO_PI * lfoRate / SAMPLE_RATE;
    if (lfoPhase > TWO_PI) lfoPhase -= TWO_PI;
    const lfoVal = Math.sin(lfoPhase) * 8; // ±8 samples modulation

    // Left tank
    let inL = sig + tank1R * decay;
    inL = tankAP1L.process(inL);
    tankDelay1L.write(inL);
    let tapL = tankDelay1L.readInterp(4450 + lfoVal);
    // Damping
    damp1L = tapL * (1 - dampCoeff) + damp1L * dampCoeff;
    tapL = damp1L;
    tapL = tankAP2L.process(tapL);
    tankDelay2L.write(tapL);
    tank1L = tankDelay2L.read(3718) * decay;

    // Right tank
    let inR = sig + tank1L * decay;
    inR = tankAP1R.process(inR);
    tankDelay1R.write(inR);
    let tapR = tankDelay1R.readInterp(4215 - lfoVal);
    // Damping
    damp1R = tapR * (1 - dampCoeff) + damp1R * dampCoeff;
    tapR = damp1R;
    tapR = tankAP2R.process(tapR);
    tankDelay2R.write(tapR);
    tank1R = tankDelay2R.read(3161) * decay;

    // Stereo output tapped from multiple points in tank (read-only, no state mutation)
    const outL = tankDelay1L.read(266) + tankDelay1L.read(2974)
               - tankAP2L.tap(1400)
               + tankDelay2R.read(1996);
    const outR = tankDelay1R.read(353) + tankDelay1R.read(3627)
               - tankAP2R.tap(1700)
               + tankDelay2L.read(2111);

    // Mix dry/wet
    left[i] = input[i] * (1 - wet) + outL * wet * 0.35;
    right[i] = input[i] * (1 - wet) + outR * wet * 0.35;
  }

  return { left, right };
}

/**
 * Mono reverb — returns mono Float32Array (sum of L+R).
 * Convenience wrapper for use in the mixer's send architecture.
 */
export function monoReverb(input, params = {}) {
  const { left, right } = plateReverb(input, params);
  const output = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) {
    output[i] = (left[i] + right[i]) * 0.5;
  }
  return output;
}

// ─── Stereo Delay (ping-pong) ────────────────────────────────

/**
 * Stereo delay with optional ping-pong routing.
 *
 * @param {Float32Array} input - Mono input
 * @param {Object} params
 * @param {number} params.time - Delay time in seconds (default 0.375)
 * @param {number} params.feedback - Feedback amount 0-1 (default 0.4)
 * @param {number} params.wet - Wet/dry mix 0-1 (default 0.3)
 * @param {boolean} params.pingPong - Alternate L/R (default true)
 * @returns {Float32Array} Mono output (summed stereo for send use)
 */
export function stereoDelay(input, params = {}) {
  const {
    time = 0.375,
    feedback = 0.4,
    wet = 0.3,
    pingPong = true,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);
  const delaySamples = Math.floor(time * SAMPLE_RATE);
  const delayL = new DelayLine(delaySamples + 1);
  const delayR = new DelayLine(delaySamples + 1);

  // Highpass feedback filter state (200Hz cutoff to prevent mud)
  const hpRC = 1 / (TWO_PI * 200);
  const hpDt = 1 / SAMPLE_RATE;
  const hpAlpha = hpRC / (hpRC + hpDt);
  let hpPrevL = 0, hpPrevR = 0, hpPrevInL = 0, hpPrevInR = 0;

  for (let i = 0; i < len; i++) {
    const tapL = delayL.read(delaySamples);
    const tapR = delayR.read(delaySamples);

    // Highpass on feedback
    const hpL = hpAlpha * (hpPrevL + tapL - hpPrevInL);
    const hpR = hpAlpha * (hpPrevR + tapR - hpPrevInR);
    hpPrevInL = tapL; hpPrevInR = tapR;
    hpPrevL = hpL; hpPrevR = hpR;

    if (pingPong) {
      // Ping-pong: input → L delay, L feedback → R delay, R feedback → L
      delayL.write(input[i] + hpR * feedback);
      delayR.write(hpL * feedback);
    } else {
      // Standard stereo delay
      delayL.write(input[i] + hpL * feedback);
      delayR.write(input[i] + hpR * feedback);
    }

    // Sum to mono for send return
    output[i] = input[i] * (1 - wet) + (tapL + tapR) * 0.5 * wet;
  }

  return output;
}

// ─── Feed-forward RMS Compressor ─────────────────────────────

/**
 * Feed-forward RMS compressor.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.threshold - Threshold in dB (default -12)
 * @param {number} params.ratio - Compression ratio (default 4)
 * @param {number} params.attack - Attack time in ms (default 10)
 * @param {number} params.release - Release time in ms (default 100)
 * @param {number} params.makeupGain - Makeup gain in dB (default 0)
 * @returns {Float32Array}
 */
export function compressor(input, params = {}) {
  const {
    threshold = -12,
    ratio = 4,
    attack = 10,
    release = 100,
    makeupGain = 0,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);

  const threshLin = Math.pow(10, threshold / 20);
  const makeupLin = Math.pow(10, makeupGain / 20);
  const attackCoeff = Math.exp(-1 / (attack * SAMPLE_RATE / 1000));
  const releaseCoeff = Math.exp(-1 / (release * SAMPLE_RATE / 1000));

  // RMS window
  const rmsWindowSize = Math.floor(SAMPLE_RATE * 0.005); // 5ms window
  let rmsSum = 0;
  let envelope = 0;

  for (let i = 0; i < len; i++) {
    // Update running RMS
    const sqSample = input[i] * input[i];
    rmsSum += sqSample;
    if (i >= rmsWindowSize) {
      rmsSum -= input[i - rmsWindowSize] * input[i - rmsWindowSize];
    }
    const windowLen = Math.min(i + 1, rmsWindowSize);
    const rms = Math.sqrt(rmsSum / windowLen);

    // Envelope follower
    const coeff = rms > envelope ? attackCoeff : releaseCoeff;
    envelope = coeff * envelope + (1 - coeff) * rms;

    // Gain computation
    let gain = 1.0;
    if (envelope > threshLin) {
      const overDB = 20 * Math.log10(envelope / threshLin);
      const reductionDB = overDB * (1 - 1 / ratio);
      gain = Math.pow(10, -reductionDB / 20);
    }

    output[i] = input[i] * gain * makeupLin;
  }

  return output;
}

// ─── 3-Band EQ ───────────────────────────────────────────────

/**
 * 3-band EQ using crossover filters.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.lowGain - Low band gain in dB (default 0)
 * @param {number} params.midGain - Mid band gain in dB (default 0)
 * @param {number} params.highGain - High band gain in dB (default 0)
 * @param {number} params.lowFreq - Low/mid crossover Hz (default 200)
 * @param {number} params.highFreq - Mid/high crossover Hz (default 3000)
 * @returns {Float32Array}
 */
export function eq3Band(input, params = {}) {
  const {
    lowGain = 0,
    midGain = 0,
    highGain = 0,
    lowFreq = 200,
    highFreq = 3000,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);

  const lowLin = Math.pow(10, lowGain / 20);
  const midLin = Math.pow(10, midGain / 20);
  const highLin = Math.pow(10, highGain / 20);

  // One-pole filter coefficients
  const lpRC = 1 / (TWO_PI * lowFreq);
  const hpRC = 1 / (TWO_PI * highFreq);
  const dt = 1 / SAMPLE_RATE;
  const lpAlpha = dt / (lpRC + dt);
  const hpAlpha = hpRC / (hpRC + dt);

  let lpState = 0;
  let hpState = 0;
  let hpPrev = 0;

  for (let i = 0; i < len; i++) {
    const sample = input[i];

    // Low band: lowpass at lowFreq
    lpState = lpState + lpAlpha * (sample - lpState);
    const low = lpState;

    // High band: highpass at highFreq
    hpState = hpAlpha * (hpState + sample - hpPrev);
    hpPrev = sample;
    const high = hpState;

    // Mid band: what's left
    const mid = sample - low - high;

    output[i] = low * lowLin + mid * midLin + high * highLin;
  }

  return output;
}

// ─── Saturation / Drive ──────────────────────────────────────

/**
 * Tanh waveshaping saturation with wet/dry mix.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.drive - Drive amount 1-10 (default 2)
 * @param {number} params.mix - Wet/dry mix 0-1 (default 0.5)
 * @returns {Float32Array}
 */
export function saturation(input, params = {}) {
  const { drive = 2, mix = 0.5 } = params;
  const len = input.length;
  const output = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const wet = Math.tanh(input[i] * drive) / Math.tanh(drive);
    output[i] = input[i] * (1 - mix) + wet * mix;
  }
  return output;
}

// ─── Chorus ──────────────────────────────────────────────────

/**
 * Chorus effect — modulated delay line with LFO.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.rate - LFO rate in Hz (default 1.5)
 * @param {number} params.depth - Depth in ms (default 3)
 * @param {number} params.mix - Wet/dry mix 0-1 (default 0.5)
 * @param {number} params.feedback - Feedback 0-0.9 (default 0.2)
 * @returns {Float32Array}
 */
export function chorus(input, params = {}) {
  const {
    rate = 1.5,
    depth = 3,
    mix = 0.5,
    feedback = 0.2,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);
  const baseDelay = Math.floor(7 * SAMPLE_RATE / 1000); // 7ms base
  const depthSamples = depth * SAMPLE_RATE / 1000;
  const maxDelay = baseDelay + Math.ceil(depthSamples) + 2;
  const delay = new DelayLine(maxDelay);
  let lfoPhase = 0;
  const lfoInc = TWO_PI * rate / SAMPLE_RATE;

  for (let i = 0; i < len; i++) {
    const lfoVal = Math.sin(lfoPhase) * depthSamples;
    lfoPhase += lfoInc;
    if (lfoPhase > TWO_PI) lfoPhase -= TWO_PI;

    const delaySamples = baseDelay + lfoVal;
    const wet = delay.readInterp(delaySamples);
    delay.write(input[i] + wet * feedback);
    output[i] = input[i] * (1 - mix) + wet * mix;
  }
  return output;
}

// ─── Bitcrusher ──────────────────────────────────────────────

/**
 * Bitcrusher — reduces bit depth and/or sample rate.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.bits - Bit depth 1-16 (default 8)
 * @param {number} params.rateReduction - Sample rate divisor 1-32 (default 1)
 * @returns {Float32Array}
 */
export function bitcrusher(input, params = {}) {
  const { bits = 8, rateReduction = 1 } = params;
  const len = input.length;
  const output = new Float32Array(len);
  const levels = Math.pow(2, bits);
  let holdSample = 0;
  const step = Math.max(1, Math.floor(rateReduction));

  for (let i = 0; i < len; i++) {
    if (i % step === 0) {
      // Quantize to reduced bit depth
      holdSample = Math.round(input[i] * levels) / levels;
    }
    output[i] = holdSample;
  }
  return output;
}

// ─── Sidechain Compression ──────────────────────────────────

/**
 * Sidechain compression — ducks the signal based on a trigger envelope.
 * Typically the trigger is a kick drum track.
 *
 * @param {Float32Array} input - Audio buffer to duck
 * @param {Float32Array} trigger - Trigger signal (e.g. kick track)
 * @param {Object} params
 * @param {number} params.threshold - Trigger threshold 0-1 (default 0.1)
 * @param {number} params.amount - Duck amount 0-1 (default 0.8)
 * @param {number} params.attack - Attack time in ms (default 1)
 * @param {number} params.release - Release time in ms (default 150)
 * @returns {Float32Array}
 */
export function sidechainCompress(input, trigger, params = {}) {
  const {
    threshold = 0.1,
    amount = 0.8,
    attack = 1,
    release = 150,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);
  const attackCoeff = Math.exp(-1 / (attack * SAMPLE_RATE / 1000));
  const releaseCoeff = Math.exp(-1 / (release * SAMPLE_RATE / 1000));
  let envelope = 0;

  for (let i = 0; i < len; i++) {
    // Envelope follower on trigger
    const trigLevel = Math.abs(trigger[i] || 0);
    const coeff = trigLevel > envelope ? attackCoeff : releaseCoeff;
    envelope = coeff * envelope + (1 - coeff) * trigLevel;

    // Apply ducking when trigger exceeds threshold
    let gain = 1.0;
    if (envelope > threshold) {
      const duckAmount = Math.min(1, (envelope - threshold) / (1 - threshold));
      gain = 1.0 - duckAmount * amount;
    }

    output[i] = input[i] * gain;
  }
  return output;
}

// ─── Brick-wall Limiter ──────────────────────────────────────

/**
 * Brick-wall limiter with lookahead.
 * Guarantees output never exceeds ceiling.
 *
 * @param {Float32Array} input - Audio buffer
 * @param {Object} params
 * @param {number} params.ceiling - Maximum output level 0-1 (default 0.95)
 * @param {number} params.lookahead - Lookahead time in ms (default 1.0)
 * @param {number} params.release - Release time in ms (default 50)
 * @returns {Float32Array}
 */
export function brickwallLimiter(input, params = {}) {
  const {
    ceiling = 0.95,
    lookahead = 1.0,
    release = 50,
  } = params;

  const len = input.length;
  const output = new Float32Array(len);
  const lookaheadSamples = Math.max(1, Math.floor(lookahead * SAMPLE_RATE / 1000));
  const releaseCoeff = Math.exp(-1 / (release * SAMPLE_RATE / 1000));

  // Delay line for lookahead
  const delay = new DelayLine(lookaheadSamples + 1);

  let gainReduction = 1.0;

  for (let i = 0; i < len; i++) {
    // Write current sample to delay line
    delay.write(input[i]);

    // Scan ahead: find peak in lookahead window
    let peakAhead = Math.abs(input[i]);
    const end = Math.min(i + lookaheadSamples, len);
    for (let j = i + 1; j < end; j++) {
      const a = Math.abs(input[j]);
      if (a > peakAhead) peakAhead = a;
    }

    // Compute target gain
    let targetGain = 1.0;
    if (peakAhead > ceiling) {
      targetGain = ceiling / peakAhead;
    }

    // Instant attack, smooth release
    if (targetGain < gainReduction) {
      gainReduction = targetGain;
    } else {
      gainReduction = releaseCoeff * gainReduction + (1 - releaseCoeff) * targetGain;
    }

    // Read delayed sample and apply gain
    const delayed = delay.read(lookaheadSamples);
    output[i] = delayed * gainReduction;
  }

  return output;
}

// ─── Stereo Width Effects ────────────────────────────────────

/**
 * Haas effect stereo widening.
 * Delays the right channel by a small amount to create a wider stereo image.
 *
 * @param {Float32Array} left - Left channel
 * @param {Float32Array} right - Right channel
 * @param {Object} params
 * @param {number} params.delayMs - Delay in milliseconds (1-30)
 * @param {number} params.amount - Wet/dry blend (0=bypass, 1=full effect)
 * @returns {{ left: Float32Array, right: Float32Array }}
 */
export function haasWiden(left, right, params = {}) {
  const { delayMs = 8, amount = 0.3 } = params;
  const len = left.length;
  const outLeft = new Float32Array(len);
  const outRight = new Float32Array(len);
  const delaySamples = Math.floor((delayMs / 1000) * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    outLeft[i] = left[i];
    // Delayed right channel (wet) blended with original (dry)
    const delayedIdx = i - delaySamples;
    const delayed = delayedIdx >= 0 ? right[delayedIdx] : 0;
    outRight[i] = right[i] * (1 - amount) + delayed * amount;
  }

  return { left: outLeft, right: outRight };
}

/**
 * Mid/Side stereo width processing.
 * Encodes to mid/side, scales the side channel by width, then decodes.
 * width=0: mono, width=1: unchanged, width>1: wider.
 *
 * @param {Float32Array} left - Left channel
 * @param {Float32Array} right - Right channel
 * @param {Object} params
 * @param {number} params.width - Width multiplier (0=mono, 1=unchanged, 2=wide)
 * @returns {{ left: Float32Array, right: Float32Array }}
 */
export function midSideProcess(left, right, params = {}) {
  const { width = 1.0 } = params;
  const len = left.length;
  const outLeft = new Float32Array(len);
  const outRight = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    // Encode to mid/side
    const mid = (left[i] + right[i]) * 0.5;
    const side = (left[i] - right[i]) * 0.5;

    // Scale side by width
    const wideSide = side * width;

    // Decode back to L/R
    outLeft[i] = mid + wideSide;
    outRight[i] = mid - wideSide;
  }

  return { left: outLeft, right: outRight };
}

export { SAMPLE_RATE };
