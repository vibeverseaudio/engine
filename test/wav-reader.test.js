import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WavWriter } from '../src/utils/wav-writer.js';
import { decodeWav } from '../src/utils/wav-reader.js';

describe('WAV Reader', () => {
  it('should round-trip 16-bit mono WAV', () => {
    const sampleRate = 44100;
    const writer = new WavWriter(sampleRate, 1, 16);

    // Generate a 440 Hz sine wave (1 second)
    const numSamples = sampleRate;
    const input = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      input[i] = Math.sin(2 * Math.PI * 440 * i / sampleRate);
    }

    const wavBuffer = writer.encode(input);
    const decoded = decodeWav(wavBuffer);

    assert.equal(decoded.sampleRate, sampleRate);
    assert.equal(decoded.channels, 1);
    assert.equal(decoded.bitDepth, 16);
    assert.equal(decoded.samples.length, numSamples);

    // Check a few samples (16-bit quantization allows ~1/32768 error)
    for (let i = 0; i < 100; i++) {
      assert.ok(Math.abs(decoded.samples[i] - input[i]) < 0.001,
        `Sample ${i}: expected ~${input[i].toFixed(4)}, got ${decoded.samples[i].toFixed(4)}`);
    }
  });

  it('should round-trip 16-bit stereo WAV and mixdown to mono', () => {
    const sampleRate = 44100;
    const writer = new WavWriter(sampleRate, 2, 16);

    const numSamples = 1000;
    const left = new Float32Array(numSamples);
    const right = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      left[i] = 0.5;   // Constant left
      right[i] = -0.5;  // Constant right
    }

    const wavBuffer = writer.encode([left, right]);
    const decoded = decodeWav(wavBuffer);

    assert.equal(decoded.channels, 2);
    assert.equal(decoded.samples.length, numSamples);

    // Mono mixdown should be (0.5 + -0.5) / 2 ≈ 0
    for (let i = 0; i < 100; i++) {
      assert.ok(Math.abs(decoded.samples[i]) < 0.001,
        `Sample ${i}: expected ~0, got ${decoded.samples[i].toFixed(4)}`);
    }
  });

  it('should reject non-WAV files', () => {
    const notWav = Buffer.alloc(100, 0);
    notWav.write('NOTW', 0);
    assert.throws(() => decodeWav(notWav), /Not a RIFF file/);
  });

  it('should reject files that are too small', () => {
    const tiny = Buffer.alloc(10, 0);
    assert.throws(() => decodeWav(tiny), /too small/);
  });

  it('should handle silence correctly', () => {
    const sampleRate = 44100;
    const writer = new WavWriter(sampleRate, 1, 16);
    const silence = new Float32Array(1000);

    const wavBuffer = writer.encode(silence);
    const decoded = decodeWav(wavBuffer);

    assert.equal(decoded.samples.length, 1000);
    for (let i = 0; i < decoded.samples.length; i++) {
      assert.equal(decoded.samples[i], 0);
    }
  });
});
