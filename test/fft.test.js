import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fft, magnitude, hannWindow, hammingWindow, padToPowerOf2 } from '../src/analysis/fft.js';

describe('FFT', () => {
  it('should detect a single sine wave frequency', () => {
    const N = 1024;
    const sampleRate = 1024; // 1 Hz per bin for easy math
    const freq = 100; // 100 Hz sine
    const signal = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      signal[i] = Math.sin(2 * Math.PI * freq * i / sampleRate);
    }

    const result = fft(signal);
    const mag = magnitude(result);

    // Find the peak bin
    let peakBin = 0;
    let peakVal = 0;
    for (let i = 1; i < mag.length; i++) {
      if (mag[i] > peakVal) {
        peakVal = mag[i];
        peakBin = i;
      }
    }

    // Peak should be at bin 100 (100 Hz with 1 Hz/bin resolution)
    assert.equal(peakBin, freq, `Expected peak at bin ${freq}, got ${peakBin}`);
  });

  it('should detect two sine waves', () => {
    const N = 2048;
    const sampleRate = 2048;
    const freq1 = 100;
    const freq2 = 300;
    const signal = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      signal[i] = Math.sin(2 * Math.PI * freq1 * i / sampleRate)
                + Math.sin(2 * Math.PI * freq2 * i / sampleRate);
    }

    const result = fft(signal);
    const mag = magnitude(result);

    // Find the two highest peaks
    const peaks = [];
    for (let i = 1; i < mag.length - 1; i++) {
      if (mag[i] > mag[i - 1] && mag[i] > mag[i + 1] && mag[i] > N / 4) {
        peaks.push(i);
      }
    }

    assert.ok(peaks.includes(freq1), `Should detect peak at ${freq1} Hz`);
    assert.ok(peaks.includes(freq2), `Should detect peak at ${freq2} Hz`);
  });

  it('should throw for non-power-of-2 input', () => {
    const signal = new Float32Array(100);
    assert.throws(() => fft(signal), /power of 2/);
  });

  it('should handle DC signal', () => {
    const N = 256;
    const signal = new Float32Array(N);
    signal.fill(1.0);

    const result = fft(signal);
    const mag = magnitude(result);

    // DC component should be dominant (bin 0)
    assert.ok(mag[0] > mag[1] * 10, 'DC bin should be dominant');
  });
});

describe('Windowing', () => {
  it('hannWindow should taper to zero at edges', () => {
    const signal = new Float32Array(256).fill(1.0);
    const windowed = hannWindow(signal);

    assert.ok(Math.abs(windowed[0]) < 0.001, 'Start should be near zero');
    assert.ok(Math.abs(windowed[255]) < 0.001, 'End should be near zero');
    // Middle should be close to 1
    assert.ok(windowed[128] > 0.9, 'Middle should be close to 1');
  });

  it('hammingWindow should have non-zero edges', () => {
    const signal = new Float32Array(256).fill(1.0);
    const windowed = hammingWindow(signal);

    // Hamming window has small non-zero values at edges (~0.08)
    assert.ok(windowed[0] > 0.05, 'Start should be non-zero');
    assert.ok(windowed[0] < 0.15, 'Start should be small');
  });
});

describe('padToPowerOf2', () => {
  it('should not pad power-of-2 signals', () => {
    const signal = new Float32Array(256);
    const padded = padToPowerOf2(signal);
    assert.equal(padded.length, 256);
  });

  it('should pad to next power of 2', () => {
    const signal = new Float32Array(300);
    const padded = padToPowerOf2(signal);
    assert.equal(padded.length, 512);
    // Original data preserved
    signal[0] = 1.0;
    const padded2 = padToPowerOf2(signal);
    assert.equal(padded2[0], 1.0);
  });
});
