/**
 * Audio sample generator - creates synthetic instrument samples as raw audio.
 * Generates kicks, snares, hi-hats, bass, synth leads, pads, and more.
 * All pure math - no external audio libraries needed.
 */

import { noteToFreq, midiToFreq, durationToSamples } from './utils/music-theory.js';

const SAMPLE_RATE = 44100;
const TWO_PI = 2 * Math.PI;

// ─── Oscillators ───────────────────────────────────────────────

function sine(phase) { return Math.sin(phase); }
function square(phase) { return Math.sin(phase) > 0 ? 1 : -1; }
function sawtooth(phase) { return 2 * ((phase / TWO_PI) % 1) - 1; }
function triangle(phase) { return 2 * Math.abs(2 * ((phase / TWO_PI) % 1) - 1) - 1; }
function noise() { return Math.random() * 2 - 1; }

const OSCILLATORS = { sine, square, sawtooth, triangle, noise };

// ─── Envelope (ADSR) ──────────────────────────────────────────

function adsr(sampleIndex, totalSamples, attack, decay, sustain, release) {
  const t = sampleIndex / SAMPLE_RATE;
  const totalDuration = totalSamples / SAMPLE_RATE;
  const releaseStart = totalDuration - release;

  if (t < attack) {
    return t / attack; // Attack
  } else if (t < attack + decay) {
    return 1 - (1 - sustain) * ((t - attack) / decay); // Decay
  } else if (t < releaseStart) {
    return sustain; // Sustain
  } else {
    return sustain * (1 - (t - releaseStart) / release); // Release
  }
}

// ─── Filters ──────────────────────────────────────────────────

/**
 * Simple one-pole low-pass filter.
 */
function lowPass(samples, cutoffHz) {
  const rc = 1 / (TWO_PI * cutoffHz);
  const dt = 1 / SAMPLE_RATE;
  const alpha = dt / (rc + dt);
  const output = new Float32Array(samples.length);
  output[0] = samples[0];
  for (let i = 1; i < samples.length; i++) {
    output[i] = output[i - 1] + alpha * (samples[i] - output[i - 1]);
  }
  return output;
}

/**
 * Simple one-pole high-pass filter.
 */
function highPass(samples, cutoffHz) {
  const rc = 1 / (TWO_PI * cutoffHz);
  const dt = 1 / SAMPLE_RATE;
  const alpha = rc / (rc + dt);
  const output = new Float32Array(samples.length);
  output[0] = samples[0];
  for (let i = 1; i < samples.length; i++) {
    output[i] = alpha * (output[i - 1] + samples[i] - samples[i - 1]);
  }
  return output;
}

/**
 * Hal Chamberlin State Variable Filter — 12dB/octave with resonance.
 * Provides lowpass, highpass, bandpass, and notch in one pass.
 *
 * @param {Float32Array} samples - Input buffer
 * @param {number} cutoffHz - Filter cutoff frequency
 * @param {number} Q - Resonance (0.5 = no resonance, 20 = high resonance)
 * @param {string} type - 'lowpass', 'highpass', 'bandpass', 'notch'
 * @returns {Float32Array}
 */
function svFilter(samples, cutoffHz, Q = 1, type = 'lowpass') {
  const output = new Float32Array(samples.length);
  const q = 1 / Q;
  let low = 0, band = 0, high = 0;

  for (let i = 0; i < samples.length; i++) {
    const f = 2 * Math.sin(Math.PI * Math.min(cutoffHz, SAMPLE_RATE * 0.45) / SAMPLE_RATE);
    low += f * band;
    high = samples[i] - low - q * band;
    band += f * high;

    switch (type) {
      case 'highpass': output[i] = high; break;
      case 'bandpass': output[i] = band; break;
      case 'notch':    output[i] = low + high; break;
      default:         output[i] = low; break;
    }
  }

  return output;
}

/**
 * SVF with time-varying cutoff — for filter envelopes and LFO modulation.
 * cutoffFn(sampleIndex) returns the cutoff frequency at each sample.
 *
 * @param {Float32Array} samples - Input buffer
 * @param {function} cutoffFn - Function(index) → cutoff Hz
 * @param {number} Q - Resonance
 * @param {string} type - Filter type
 * @returns {Float32Array}
 */
function svFilterModulated(samples, cutoffFn, Q = 1, type = 'lowpass') {
  const output = new Float32Array(samples.length);
  const q = 1 / Q;
  let low = 0, band = 0, high = 0;

  for (let i = 0; i < samples.length; i++) {
    const cutoff = cutoffFn(i);
    const f = 2 * Math.sin(Math.PI * Math.min(cutoff, SAMPLE_RATE * 0.45) / SAMPLE_RATE);
    low += f * band;
    high = samples[i] - low - q * band;
    band += f * high;

    switch (type) {
      case 'highpass': output[i] = high; break;
      case 'bandpass': output[i] = band; break;
      case 'notch':    output[i] = low + high; break;
      default:         output[i] = low; break;
    }
  }

  return output;
}

/**
 * Filter envelope — sweeps SVF cutoff from start→peak over attack, then decays.
 *
 * @param {Float32Array} samples - Input buffer
 * @param {Object} params
 * @param {number} params.startCutoff - Initial cutoff Hz
 * @param {number} params.peakCutoff - Peak cutoff Hz
 * @param {number} params.Q - Resonance
 * @param {number} params.attack - Attack time in seconds
 * @param {number} params.decay - Decay time in seconds
 * @returns {Float32Array}
 */
function filterEnvelope(samples, params = {}) {
  const {
    startCutoff = 200,
    peakCutoff = 4000,
    Q = 2,
    attack = 0.01,
    decay = 0.3,
  } = params;

  const attackSamples = attack * SAMPLE_RATE;
  const decaySamples = decay * SAMPLE_RATE;

  return svFilterModulated(samples, (i) => {
    if (i < attackSamples) {
      // Attack: sweep from start to peak
      const t = i / attackSamples;
      return startCutoff + (peakCutoff - startCutoff) * t;
    }
    // Decay: exponential fall from peak back toward start
    const t = (i - attackSamples) / decaySamples;
    return startCutoff + (peakCutoff - startCutoff) * Math.exp(-t * 3);
  }, Q);
}

// ─── Effects ──────────────────────────────────────────────────

function distortion(samples, amount = 2) {
  const output = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    output[i] = Math.tanh(samples[i] * amount);
  }
  return output;
}

function bitcrush(samples, bits = 8) {
  const levels = Math.pow(2, bits);
  const output = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    output[i] = Math.round(samples[i] * levels) / levels;
  }
  return output;
}

// ─── Drum Generators ──────────────────────────────────────────

/**
 * Generate a kick drum sample.
 * Uses a sine wave with rapid pitch drop + distortion.
 */
export function generateKick(opts = {}) {
  const {
    duration = 0.5,
    startFreq = 150,
    endFreq = 40,
    attack = 0.005,
    decay = 0.3,
    gain = 0.9,
    punch = 0.3,
  } = opts;

  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * (1 / decay) * 4);

    // Pitch sweep from high to low
    const freqT = startFreq + (endFreq - startFreq) * (1 - Math.exp(-t * 20));
    const phase = TWO_PI * freqT * t;

    // Main body
    let sample = Math.sin(phase) * env;

    // Punch transient at the beginning
    if (t < punch) {
      sample += Math.sin(TWO_PI * startFreq * 2 * t) * (1 - t / punch) * 0.5;
    }

    // Attack click
    if (t < attack) {
      sample += noise() * (1 - t / attack) * 0.3;
    }

    output[i] = sample * gain;
  }

  return distortion(output, 1.2);
}

/**
 * Generate a snare drum sample.
 * Tonal body (sine) + noise burst filtered through bandpass.
 */
export function generateSnare(opts = {}) {
  const {
    duration = 0.3,
    toneFreq = 200,
    gain = 0.8,
  } = opts;

  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const toneEnv = Math.exp(-t * 20);
    const noiseEnv = Math.exp(-t * 10);

    const tone = Math.sin(TWO_PI * toneFreq * t) * toneEnv * 0.5;
    const noiseComponent = noise() * noiseEnv * 0.6;

    output[i] = (tone + noiseComponent) * gain;
  }

  // Bandpass the noise: high-pass then low-pass
  const filtered = lowPass(highPass(output, 500), 8000);
  // Mix filtered with some of the original for body
  for (let i = 0; i < numSamples; i++) {
    output[i] = filtered[i] * 0.7 + output[i] * 0.3;
  }

  return output;
}

/**
 * Generate a hi-hat sample.
 * Filtered noise with very fast decay.
 */
export function generateHiHat(opts = {}) {
  const {
    duration = 0.1,
    open = false,
    gain = 0.5,
  } = opts;

  const dur = open ? Math.max(duration, 0.3) : duration;
  const numSamples = durationToSamples(dur);
  const output = new Float32Array(numSamples);
  const decayRate = open ? 5 : 40;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * decayRate);

    // Mix of metallic squares at high freq + noise
    const metallic = (
      square(TWO_PI * 3578 * t) * 0.3 +
      square(TWO_PI * 4891 * t) * 0.3 +
      noise() * 0.4
    );

    output[i] = metallic * env * gain;
  }

  return highPass(output, 6000);
}

/**
 * Generate a clap sample.
 * Multiple noise bursts with reverb tail.
 */
export function generateClap(opts = {}) {
  const { duration = 0.3, gain = 0.7 } = opts;
  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);

  // Multiple micro-hits
  const hitTimes = [0, 0.01, 0.02, 0.025];
  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    let sample = 0;

    for (const hitTime of hitTimes) {
      const dt = t - hitTime;
      if (dt >= 0 && dt < 0.01) {
        sample += noise() * (1 - dt / 0.01) * 0.5;
      }
    }

    // Decay tail
    if (t > 0.025) {
      sample += noise() * Math.exp(-(t - 0.025) * 15) * 0.4;
    }

    output[i] = sample * gain;
  }

  return lowPass(highPass(output, 800), 5000);
}

// ─── Tonal Generators ─────────────────────────────────────────

/**
 * Generate a bass note sample.
 * Uses detuned sawtooth waves with filter.
 */
export function generateBass(note, opts = {}) {
  const {
    duration = 0.5,
    type = 'sub',     // 'sub', 'pluck', 'reese', 'acid'
    gain = 0.7,
    attack = 0.01,
    decay = 0.2,
    sustain = 0.6,
    release = 0.1,
  } = opts;

  const freq = typeof note === 'string' ? noteToFreq(note) : midiToFreq(note);
  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = adsr(i, numSamples, attack, decay, sustain, release);
    const phase = TWO_PI * freq * t;
    let sample;

    switch (type) {
      case 'sub':
        // Pure sine sub bass
        sample = sine(phase) * 0.8 + sine(phase * 2) * 0.2;
        break;
      case 'pluck':
        // Fast decay sawtooth
        sample = sawtooth(phase) * Math.exp(-t * 8);
        break;
      case 'reese':
        // Two detuned saws
        sample = sawtooth(phase) * 0.5 + sawtooth(TWO_PI * freq * 1.005 * t) * 0.5;
        break;
      case 'acid':
        // Square with filter sweep
        sample = square(phase) * 0.6 + sawtooth(phase) * 0.4;
        break;
      default:
        sample = sine(phase);
    }

    output[i] = sample * env * gain;
  }

  // Apply appropriate filtering
  if (type === 'sub') return lowPass(output, 200);
  if (type === 'acid') {
    // Classic acid squelch: fast filter sweep with resonance
    return filterEnvelope(output, {
      startCutoff: 200,
      peakCutoff: 4000,
      Q: 8,
      attack: 0.005,
      decay: 0.15,
    });
  }
  if (type === 'pluck') {
    // Pluck bass: fast filter sweep for attack transient
    return filterEnvelope(output, {
      startCutoff: 300,
      peakCutoff: 3000,
      Q: 3,
      attack: 0.005,
      decay: 0.2,
    });
  }
  return svFilter(output, 2000, 1.5);
}

/**
 * Generate a synth lead/melody sample.
 */
export function generateSynth(note, opts = {}) {
  const {
    duration = 0.5,
    waveform = 'sawtooth',  // 'sine', 'square', 'sawtooth', 'triangle'
    gain = 0.5,
    attack = 0.02,
    decay = 0.1,
    sustain = 0.7,
    release = 0.15,
    detune = 0,             // Cents
    filterCutoff = 5000,
    vibrato = 0,            // Hz
    vibratoDepth = 0,       // Cents
  } = opts;

  const freq = typeof note === 'string' ? noteToFreq(note) : midiToFreq(note);
  const detuneRatio = Math.pow(2, detune / 1200);
  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);
  const oscFn = OSCILLATORS[waveform] || sine;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = adsr(i, numSamples, attack, decay, sustain, release);

    // Vibrato modulation
    let modFreq = freq * detuneRatio;
    if (vibrato > 0 && vibratoDepth > 0) {
      const vibMod = Math.sin(TWO_PI * vibrato * t) * vibratoDepth;
      modFreq *= Math.pow(2, vibMod / 1200);
    }

    const phase = TWO_PI * modFreq * t;
    output[i] = oscFn(phase) * env * gain;
  }

  // SVF with filter envelope tracking amp ADSR: starts bright, decays to cutoff
  return filterEnvelope(output, {
    startCutoff: filterCutoff,
    peakCutoff: Math.min(filterCutoff * 2, 16000),
    Q: 1.5,
    attack: attack,
    decay: decay + 0.1,
  });
}

/**
 * Generate a pad/chord sample (multiple detuned voices).
 */
export function generatePad(notes, opts = {}) {
  const {
    duration = 2.0,
    gain = 0.4,
    attack = 0.3,
    decay = 0.2,
    sustain = 0.8,
    release = 0.5,
    voices = 3,       // Unison voices per note
    detuneSpread = 15, // Cents between voices
    filterCutoff = 3000,
  } = opts;

  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);
  const noteArray = Array.isArray(notes) ? notes : [notes];

  for (const note of noteArray) {
    const freq = typeof note === 'string' ? noteToFreq(note) : midiToFreq(note);

    for (let v = 0; v < voices; v++) {
      const detuneCents = (v - (voices - 1) / 2) * (detuneSpread / voices);
      const voiceFreq = freq * Math.pow(2, detuneCents / 1200);
      const phaseOffset = Math.random() * TWO_PI;

      for (let i = 0; i < numSamples; i++) {
        const t = i / SAMPLE_RATE;
        const env = adsr(i, numSamples, attack, decay, sustain, release);
        const phase = TWO_PI * voiceFreq * t + phaseOffset;

        // Mix saw and triangle for lush pad sound
        const sample = sawtooth(phase) * 0.4 + triangle(phase) * 0.6;
        output[i] += sample * env * gain / (noteArray.length * voices);
      }
    }
  }

  // SVF with slow LFO modulation for "breathing" movement
  const lfoRate = 0.5 + Math.random() * 1.5; // 0.5–2 Hz
  const lfoDepth = filterCutoff * 0.3; // 30% depth
  return svFilterModulated(output, (i) => {
    const lfo = Math.sin(TWO_PI * lfoRate * i / SAMPLE_RATE);
    return filterCutoff + lfo * lfoDepth;
  }, 1.2);
}

/**
 * Generate an arpeggio pattern from chord notes.
 */
export function generateArp(notes, opts = {}) {
  const {
    bpm = 120,
    noteValue = '1/16',
    duration = 2.0,
    pattern = 'up',    // 'up', 'down', 'updown', 'random'
    waveform = 'square',
    gain = 0.4,
    filterCutoff = 4000,
  } = opts;

  const noteArray = Array.isArray(notes) ? notes : [notes];
  const numSamples = durationToSamples(duration);
  const output = new Float32Array(numSamples);

  // Build the note sequence based on pattern
  let sequence;
  switch (pattern) {
    case 'down':
      sequence = [...noteArray].reverse();
      break;
    case 'updown':
      sequence = [...noteArray, ...noteArray.slice(1, -1).reverse()];
      break;
    case 'random':
      sequence = noteArray.map(() => noteArray[Math.floor(Math.random() * noteArray.length)]);
      break;
    default: // 'up'
      sequence = [...noteArray];
  }

  // Calculate step duration
  const beatDur = 60 / bpm;
  const fractions = { '1/4': 1, '1/8': 0.5, '1/16': 0.25, '1/32': 0.125 };
  const stepDur = beatDur * (fractions[noteValue] || 0.25);
  const stepSamples = durationToSamples(stepDur);

  const oscFn = OSCILLATORS[waveform] || square;

  for (let i = 0; i < numSamples; i++) {
    const stepIdx = Math.floor(i / stepSamples) % sequence.length;
    const note = sequence[stepIdx];
    const freq = typeof note === 'string' ? noteToFreq(note) : midiToFreq(note);

    const t = i / SAMPLE_RATE;
    const posInStep = (i % stepSamples) / stepSamples;
    const stepEnv = posInStep < 0.1 ? posInStep / 0.1 : Math.exp(-(posInStep - 0.1) * 5);

    output[i] = oscFn(TWO_PI * freq * t) * stepEnv * gain;
  }

  return lowPass(output, filterCutoff);
}

/**
 * Pitch-shift an audio buffer by a ratio (e.g. 1.5 = up a fifth).
 * Simple resampling approach - good enough for small shifts.
 */
export function pitchShift(buffer, ratio) {
  const newLength = Math.floor(buffer.length / ratio);
  const output = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIdx = i * ratio;
    const idx = Math.floor(srcIdx);
    const frac = srcIdx - idx;

    if (idx + 1 < buffer.length) {
      // Linear interpolation
      output[i] = buffer[idx] * (1 - frac) + buffer[idx + 1] * frac;
    } else if (idx < buffer.length) {
      output[i] = buffer[idx];
    }
  }

  return output;
}

/**
 * Time-stretch a buffer to a new duration without changing pitch.
 * Uses simple overlap-add (granular) method.
 */
export function timeStretch(buffer, ratio) {
  const grainSize = 2048;
  const hopIn = Math.floor(grainSize / 2);
  const hopOut = Math.floor(hopIn * ratio);
  const outputLen = Math.floor(buffer.length * ratio);
  const output = new Float32Array(outputLen);

  // Hann window
  const window = new Float32Array(grainSize);
  for (let i = 0; i < grainSize; i++) {
    window[i] = 0.5 * (1 - Math.cos(TWO_PI * i / grainSize));
  }

  let inPos = 0;
  let outPos = 0;

  while (inPos + grainSize < buffer.length && outPos + grainSize < outputLen) {
    for (let i = 0; i < grainSize; i++) {
      if (outPos + i < outputLen) {
        output[outPos + i] += buffer[inPos + i] * window[i];
      }
    }
    inPos += hopIn;
    outPos += hopOut;
  }

  return output;
}

export { SAMPLE_RATE, lowPass, highPass, svFilter, svFilterModulated, filterEnvelope, distortion, bitcrush, noise };
