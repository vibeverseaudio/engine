import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rms, peak, crestFactor, zeroCrossingRate, spectralCentroid, classifyType, extractFeatures } from '../src/analysis/audio-features.js';

const SAMPLE_RATE = 44100;

/** Generate a sine wave for testing. */
function sine(freq, duration, sampleRate = SAMPLE_RATE) {
  const N = Math.floor(sampleRate * duration);
  const samples = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    samples[i] = Math.sin(2 * Math.PI * freq * i / sampleRate);
  }
  return samples;
}

/** Generate a percussive click/transient. */
function transient(duration = 0.1, sampleRate = SAMPLE_RATE) {
  const N = Math.floor(sampleRate * duration);
  const samples = new Float32Array(N);
  // Sharp attack, exponential decay
  for (let i = 0; i < N; i++) {
    samples[i] = Math.exp(-i / (sampleRate * 0.01)) * Math.sin(2 * Math.PI * 200 * i / sampleRate);
  }
  return samples;
}

describe('Audio Features', () => {
  describe('rms', () => {
    it('should return correct RMS for a sine wave', () => {
      const signal = sine(440, 1.0);
      const r = rms(signal);
      // RMS of a sine wave = 1/sqrt(2) ≈ 0.7071
      assert.ok(Math.abs(r - 0.7071) < 0.01, `Expected ~0.7071, got ${r}`);
    });

    it('should return 0 for silence', () => {
      const silence = new Float32Array(1000);
      assert.equal(rms(silence), 0);
    });
  });

  describe('peak', () => {
    it('should return peak amplitude', () => {
      const signal = sine(440, 0.5);
      const p = peak(signal);
      assert.ok(Math.abs(p - 1.0) < 0.01, `Expected ~1.0, got ${p}`);
    });

    it('should handle scaled signals', () => {
      const signal = sine(440, 0.5);
      for (let i = 0; i < signal.length; i++) signal[i] *= 0.5;
      const p = peak(signal);
      assert.ok(Math.abs(p - 0.5) < 0.01, `Expected ~0.5, got ${p}`);
    });
  });

  describe('crestFactor', () => {
    it('should be ~sqrt(2) for a sine wave', () => {
      const signal = sine(440, 1.0);
      const cf = crestFactor(signal);
      // Crest factor of sine = sqrt(2) ≈ 1.414
      assert.ok(Math.abs(cf - 1.414) < 0.05, `Expected ~1.414, got ${cf}`);
    });

    it('should be high for transients', () => {
      const signal = transient(0.2);
      const cf = crestFactor(signal);
      assert.ok(cf > 3, `Expected crest factor > 3 for transient, got ${cf}`);
    });
  });

  describe('zeroCrossingRate', () => {
    it('should be approximately 2x frequency for a sine wave', () => {
      const freq = 440;
      const signal = sine(freq, 1.0);
      const zcr = zeroCrossingRate(signal, SAMPLE_RATE);
      // A sine wave crosses zero twice per cycle
      assert.ok(Math.abs(zcr - freq * 2) < 10, `Expected ~${freq * 2}, got ${zcr}`);
    });
  });

  describe('spectralCentroid', () => {
    it('should be near the frequency of a sine wave', () => {
      const freq = 1000;
      const signal = sine(freq, 0.5);
      const centroid = spectralCentroid(signal, SAMPLE_RATE);
      // Should be close to the sine frequency
      assert.ok(Math.abs(centroid - freq) < 100, `Expected ~${freq}, got ${centroid}`);
    });

    it('should be higher for brighter sounds', () => {
      const low = sine(200, 0.5);
      const high = sine(4000, 0.5);
      const centroidLow = spectralCentroid(low, SAMPLE_RATE);
      const centroidHigh = spectralCentroid(high, SAMPLE_RATE);
      assert.ok(centroidHigh > centroidLow, 'High freq should have higher centroid');
    });
  });

  describe('classifyType', () => {
    it('should classify short transients as one-shot', () => {
      const signal = transient(0.2);
      assert.equal(classifyType(signal, SAMPLE_RATE), 'one-shot');
    });

    it('should classify sustained loops as loop', () => {
      // A long, sustained signal
      const signal = sine(440, 4.0);
      assert.equal(classifyType(signal, SAMPLE_RATE), 'loop');
    });

    it('should classify very short samples as one-shot', () => {
      const signal = sine(440, 0.3);
      assert.equal(classifyType(signal, SAMPLE_RATE), 'one-shot');
    });
  });

  describe('extractFeatures', () => {
    it('should return all feature fields', () => {
      const signal = sine(440, 1.0);
      const features = extractFeatures(signal, SAMPLE_RATE);

      assert.ok('duration' in features);
      assert.ok('rms' in features);
      assert.ok('peak' in features);
      assert.ok('crestFactor' in features);
      assert.ok('zeroCrossingRate' in features);
      assert.ok('spectralCentroid' in features);
      assert.ok('classification' in features);
      assert.ok(Math.abs(features.duration - 1.0) < 0.01);
    });
  });
});
