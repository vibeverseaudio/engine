import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { saturation, chorus, bitcrusher, sidechainCompress, brickwallLimiter, SAMPLE_RATE } from '../src/effects.js';

/** Generate a sine wave for testing. */
function sine(freq, duration, sampleRate = SAMPLE_RATE) {
  const N = Math.floor(sampleRate * duration);
  const buf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    buf[i] = Math.sin(2 * Math.PI * freq * i / sampleRate);
  }
  return buf;
}

/** RMS of a buffer. */
function rms(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

/** Peak absolute value of a buffer. */
function peak(buf) {
  let max = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > max) max = a;
  }
  return max;
}

// ─── saturation ─────────────────────────────────────────────────────────────

describe('saturation', () => {
  const sig = sine(440, 0.5);

  it('returns same-length output', () => {
    const out = saturation(sig, { drive: 3, mix: 0.7 });
    assert.equal(out.length, sig.length);
  });

  it('tanh waveshaping reduces peaks', () => {
    const hot = new Float32Array(sig.length);
    for (let i = 0; i < sig.length; i++) hot[i] = sig[i] * 2; // overdrive
    const out = saturation(hot, { drive: 5, mix: 1.0 });
    assert.ok(peak(out) < peak(hot), 'saturated peaks should be lower');
  });

  it('drive=1, mix=0 is passthrough', () => {
    const out = saturation(sig, { drive: 1, mix: 0 });
    for (let i = 0; i < sig.length; i++) {
      assert.ok(Math.abs(out[i] - sig[i]) < 1e-6, `sample ${i} should match`);
    }
  });

  it('higher drive produces more harmonics (higher RMS relative to fundamental)', () => {
    const lo = saturation(sig, { drive: 2, mix: 1.0 });
    const hi = saturation(sig, { drive: 8, mix: 1.0 });
    // Higher drive pushes waveform toward square → higher RMS/peak ratio
    const ratioLo = rms(lo) / peak(lo);
    const ratioHi = rms(hi) / peak(hi);
    assert.ok(ratioHi > ratioLo, 'higher drive should increase RMS/peak ratio');
  });

  it('wet/dry mix blends original and processed', () => {
    const wet = saturation(sig, { drive: 5, mix: 1.0 });
    const half = saturation(sig, { drive: 5, mix: 0.5 });
    // half-mix RMS should sit between dry and wet
    const rmsWet = rms(wet);
    const rmsDry = rms(sig);
    const rmsHalf = rms(half);
    const lo = Math.min(rmsDry, rmsWet);
    const hi = Math.max(rmsDry, rmsWet);
    assert.ok(rmsHalf >= lo * 0.95 && rmsHalf <= hi * 1.05,
      `half-mix RMS ${rmsHalf} should be between ${lo} and ${hi}`);
  });
});

// ─── chorus ─────────────────────────────────────────────────────────────────

describe('chorus', () => {
  const sig = sine(440, 0.5);

  it('returns same-length output', () => {
    const out = chorus(sig, { rate: 1.5, depth: 3, mix: 0.5 });
    assert.equal(out.length, sig.length);
  });

  it('introduces modulation (output differs from input)', () => {
    const out = chorus(sig, { rate: 1.5, depth: 3, mix: 0.8 });
    let diff = 0;
    for (let i = 0; i < sig.length; i++) diff += Math.abs(out[i] - sig[i]);
    assert.ok(diff / sig.length > 0.001, 'chorus should modulate signal');
  });

  it('mix=0 is passthrough', () => {
    const out = chorus(sig, { rate: 1.5, depth: 3, mix: 0 });
    for (let i = 0; i < sig.length; i++) {
      assert.ok(Math.abs(out[i] - sig[i]) < 1e-6, `sample ${i} should match`);
    }
  });

  it('different depth values produce different outputs', () => {
    const lo = chorus(sig, { rate: 1.5, depth: 1, mix: 0.5 });
    const hi = chorus(sig, { rate: 1.5, depth: 8, mix: 0.5 });
    let diff = 0;
    for (let i = 0; i < sig.length; i++) {
      diff += Math.abs(hi[i] - lo[i]);
    }
    assert.ok(diff / sig.length > 0.001,
      'different depth values should produce distinguishable outputs');
  });

  it('base delay introduces ~7ms offset (impulse test)', () => {
    // Impulse: single 1.0 at sample 0
    const impulse = new Float32Array(SAMPLE_RATE * 0.05); // 50ms buffer
    impulse[0] = 1.0;
    const out = chorus(impulse, { rate: 0.01, depth: 0.1, mix: 1.0, feedback: 0 });
    // Find first significant sample in output after index 0
    let firstEcho = -1;
    for (let i = 1; i < out.length; i++) {
      if (Math.abs(out[i]) > 0.01) { firstEcho = i; break; }
    }
    // ~7ms base delay = ~309 samples at 44100
    const delaySamples = Math.round(0.007 * SAMPLE_RATE);
    assert.ok(firstEcho > 0, 'should find delayed impulse');
    assert.ok(Math.abs(firstEcho - delaySamples) < 50,
      `first echo at ${firstEcho}, expected ~${delaySamples}`);
  });
});

// ─── bitcrusher ─────────────────────────────────────────────────────────────

describe('bitcrusher', () => {
  const sig = sine(440, 0.5);

  it('returns same-length output', () => {
    const out = bitcrusher(sig, { bits: 8, rateReduction: 1 });
    assert.equal(out.length, sig.length);
  });

  it('quantizes to N bit levels', () => {
    const out = bitcrusher(sig, { bits: 4, rateReduction: 1 });
    const uniqueVals = new Set();
    for (let i = 0; i < out.length; i++) uniqueVals.add(out[i]);
    // 4-bit = 16 levels, range [-1,1] → up to 2*16+1=33 unique quantized values
    assert.ok(uniqueVals.size <= 35,
      `4-bit crusher should have ≤35 unique values, got ${uniqueVals.size}`);
    // Much fewer than unquantized sine (~thousands of unique values)
    assert.ok(uniqueVals.size < 100,
      `4-bit crusher should produce far fewer unique values than original`);
  });

  it('sample-and-hold with rateReduction', () => {
    const out = bitcrusher(sig, { bits: 16, rateReduction: 8 });
    // With rateReduction=8, every group of 8 consecutive samples should have the same value
    let holdCount = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i] === out[i - 1]) holdCount++;
    }
    // Most consecutive pairs should be equal with 8x reduction
    assert.ok(holdCount > out.length * 0.7,
      `rateReduction=8 should cause sample holding, got ${holdCount}/${out.length}`);
  });

  it('bits=16, rateReduction=1 is near-transparent', () => {
    const out = bitcrusher(sig, { bits: 16, rateReduction: 1 });
    let maxErr = 0;
    for (let i = 0; i < sig.length; i++) {
      const err = Math.abs(out[i] - sig[i]);
      if (err > maxErr) maxErr = err;
    }
    // 16-bit quantization error < 1/32768
    assert.ok(maxErr < 0.001, `max error ${maxErr} should be < 0.001`);
  });
});

// ─── sidechainCompress ──────────────────────────────────────────────────────

describe('sidechainCompress', () => {
  const sig = sine(440, 0.5);

  it('returns same-length output', () => {
    const trigger = sine(2, 0.5); // slow trigger
    const out = sidechainCompress(sig, trigger, { amount: 0.8 });
    assert.equal(out.length, sig.length);
  });

  it('ducks on trigger peaks', () => {
    // Create a trigger with a loud burst at the start
    const trigger = new Float32Array(sig.length);
    for (let i = 0; i < SAMPLE_RATE * 0.05; i++) trigger[i] = 1.0;
    const out = sidechainCompress(sig, trigger, { amount: 0.9, threshold: 0.05 });
    // Early samples should be ducked
    const earlyRms = rms(out.subarray(0, SAMPLE_RATE * 0.02));
    const lateRms = rms(out.subarray(SAMPLE_RATE * 0.3, SAMPLE_RATE * 0.4));
    assert.ok(earlyRms < lateRms * 0.8,
      `early RMS ${earlyRms} should be lower than late RMS ${lateRms}`);
  });

  it('silent trigger is passthrough', () => {
    const silence = new Float32Array(sig.length); // all zeros
    const out = sidechainCompress(sig, silence, { amount: 0.8 });
    let maxErr = 0;
    for (let i = 0; i < sig.length; i++) {
      const err = Math.abs(out[i] - sig[i]);
      if (err > maxErr) maxErr = err;
    }
    assert.ok(maxErr < 1e-6, 'silent trigger should not alter signal');
  });

  it('higher amount ducks more', () => {
    const trigger = new Float32Array(sig.length);
    for (let i = 0; i < SAMPLE_RATE * 0.05; i++) trigger[i] = 1.0;
    const lo = sidechainCompress(sig, trigger, { amount: 0.3, threshold: 0.05 });
    const hi = sidechainCompress(sig, trigger, { amount: 0.9, threshold: 0.05 });
    const rmsLo = rms(lo.subarray(0, SAMPLE_RATE * 0.02));
    const rmsHi = rms(hi.subarray(0, SAMPLE_RATE * 0.02));
    assert.ok(rmsHi < rmsLo, 'higher amount should duck more');
  });
});

// ─── brickwallLimiter ───────────────────────────────────────────────────────

describe('brickwallLimiter', () => {
  const sig = sine(440, 0.5);

  it('returns same-length output', () => {
    const out = brickwallLimiter(sig, { ceiling: 0.95 });
    assert.equal(out.length, sig.length);
  });

  it('enforces ceiling on hot signal', () => {
    const hot = new Float32Array(sig.length);
    for (let i = 0; i < sig.length; i++) hot[i] = sig[i] * 3; // way over ceiling
    const out = brickwallLimiter(hot, { ceiling: 0.8 });
    assert.ok(peak(out) <= 0.81, `peak ${peak(out)} should be at or below ceiling 0.8`);
  });

  it('passes through signal below ceiling without gain reduction', () => {
    const quiet = new Float32Array(sig.length);
    for (let i = 0; i < sig.length; i++) quiet[i] = sig[i] * 0.3; // well under any ceiling
    const out = brickwallLimiter(quiet, { ceiling: 0.95 });
    // Lookahead introduces a small delay, so compare RMS instead of sample-by-sample
    const inRms = rms(quiet);
    const outRms = rms(out);
    const rmsRatio = outRms / inRms;
    assert.ok(rmsRatio > 0.95 && rmsRatio < 1.05,
      `RMS ratio ${rmsRatio} should be near 1.0 for signal below ceiling`);
    // Peak should not exceed input peak
    assert.ok(peak(out) <= peak(quiet) + 0.001,
      'output peak should not exceed input peak');
  });

  it('reduces RMS on hot signal', () => {
    const hot = new Float32Array(sig.length);
    for (let i = 0; i < sig.length; i++) hot[i] = sig[i] * 2;
    const out = brickwallLimiter(hot, { ceiling: 0.9 });
    assert.ok(rms(out) < rms(hot), 'limited RMS should be lower than input');
  });

  it('different ceilings produce different limiting', () => {
    const hot = new Float32Array(sig.length);
    for (let i = 0; i < sig.length; i++) hot[i] = sig[i] * 2;
    const hi = brickwallLimiter(hot, { ceiling: 0.95 });
    const lo = brickwallLimiter(hot, { ceiling: 0.5 });
    assert.ok(peak(lo) < peak(hi), 'lower ceiling should produce lower peak');
  });
});
