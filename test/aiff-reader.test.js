import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decodeAiff } from '../src/utils/aiff-reader.js';

/**
 * Create a minimal AIFF file buffer for testing.
 * @param {Float32Array} samples - Mono audio samples (-1 to 1)
 * @param {number} sampleRate
 * @param {number} bitDepth - 16 or 24
 * @returns {Buffer}
 */
function createAiffBuffer(samples, sampleRate = 44100, bitDepth = 16) {
  const channels = 1;
  const numFrames = samples.length;
  const bytesPerSample = bitDepth / 8;
  const ssndDataSize = numFrames * channels * bytesPerSample;
  // SSND chunk: 8 (offset + blockSize) + audio data
  const ssndChunkSize = 8 + ssndDataSize;
  // COMM chunk: 18 bytes (channels + numFrames + bitDepth + sampleRate)
  const commChunkSize = 18;
  // Total FORM size: 4 (AIFF) + 8+commChunkSize + 8+ssndChunkSize
  const formSize = 4 + (8 + commChunkSize) + (8 + ssndChunkSize);
  const buffer = Buffer.alloc(12 + 8 + commChunkSize + 8 + ssndChunkSize);
  let offset = 0;

  // FORM header
  buffer.write('FORM', offset); offset += 4;
  buffer.writeUInt32BE(formSize, offset); offset += 4;
  buffer.write('AIFF', offset); offset += 4;

  // COMM chunk
  buffer.write('COMM', offset); offset += 4;
  buffer.writeUInt32BE(commChunkSize, offset); offset += 4;
  buffer.writeInt16BE(channels, offset); offset += 2;
  buffer.writeUInt32BE(numFrames, offset); offset += 4;
  buffer.writeInt16BE(bitDepth, offset); offset += 2;
  // Write 80-bit extended sample rate
  writeExtended80(buffer, offset, sampleRate);
  offset += 10;

  // SSND chunk
  buffer.write('SSND', offset); offset += 4;
  buffer.writeUInt32BE(ssndChunkSize, offset); offset += 4;
  buffer.writeUInt32BE(0, offset); offset += 4; // ssnd offset
  buffer.writeUInt32BE(0, offset); offset += 4; // block size

  // Write audio data (big-endian)
  for (let i = 0; i < numFrames; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    if (bitDepth === 16) {
      buffer.writeInt16BE(Math.round(clamped * 32767), offset);
    } else if (bitDepth === 24) {
      const val = Math.round(clamped * 8388607);
      buffer[offset] = (val >> 16) & 0xFF;
      buffer[offset + 1] = (val >> 8) & 0xFF;
      buffer[offset + 2] = val & 0xFF;
    }
    offset += bytesPerSample;
  }

  return buffer;
}

/**
 * Write an 80-bit IEEE 754 extended precision float (big-endian).
 */
function writeExtended80(buffer, offset, value) {
  // Simple encoding for positive integers/common sample rates
  if (value === 0) {
    buffer.fill(0, offset, offset + 10);
    return;
  }

  const sign = value < 0 ? 1 : 0;
  value = Math.abs(value);

  const exponent = Math.floor(Math.log2(value));
  const mantissa = value / Math.pow(2, exponent);

  // Bias is 16383
  const biasedExp = exponent + 16383;

  // Write sign + exponent (15 bits)
  buffer[offset] = (sign << 7) | ((biasedExp >> 8) & 0x7F);
  buffer[offset + 1] = biasedExp & 0xFF;

  // Write 64-bit mantissa with explicit integer bit
  // mantissa is in range [1, 2), so bit 63 is always 1
  const mantissaHi = Math.floor(mantissa * 0x80000000) >>> 0;
  const mantissaLo = Math.floor((mantissa * 0x80000000 - mantissaHi) * 0x100000000) >>> 0;
  buffer.writeUInt32BE(mantissaHi, offset + 2);
  buffer.writeUInt32BE(mantissaLo, offset + 6);
}

describe('AIFF Reader', () => {
  it('should decode a 16-bit mono AIFF', () => {
    const sampleRate = 44100;
    const numSamples = 1000;
    const input = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      input[i] = Math.sin(2 * Math.PI * 440 * i / sampleRate);
    }

    const aiffBuffer = createAiffBuffer(input, sampleRate, 16);
    const decoded = decodeAiff(aiffBuffer);

    assert.equal(decoded.channels, 1);
    assert.equal(decoded.bitDepth, 16);
    assert.equal(decoded.samples.length, numSamples);

    // Verify sample rate is close (80-bit encoding may not be exact)
    assert.ok(Math.abs(decoded.sampleRate - sampleRate) < 1,
      `Sample rate: expected ~${sampleRate}, got ${decoded.sampleRate}`);

    // Check a few samples
    for (let i = 0; i < 50; i++) {
      assert.ok(Math.abs(decoded.samples[i] - input[i]) < 0.001,
        `Sample ${i}: expected ~${input[i].toFixed(4)}, got ${decoded.samples[i].toFixed(4)}`);
    }
  });

  it('should decode a 24-bit mono AIFF', () => {
    const sampleRate = 44100;
    const numSamples = 500;
    const input = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      input[i] = Math.sin(2 * Math.PI * 440 * i / sampleRate) * 0.8;
    }

    const aiffBuffer = createAiffBuffer(input, sampleRate, 24);
    const decoded = decodeAiff(aiffBuffer);

    assert.equal(decoded.bitDepth, 24);
    assert.equal(decoded.samples.length, numSamples);

    for (let i = 0; i < 50; i++) {
      assert.ok(Math.abs(decoded.samples[i] - input[i]) < 0.0005,
        `Sample ${i}: expected ~${input[i].toFixed(4)}, got ${decoded.samples[i].toFixed(4)}`);
    }
  });

  it('should reject non-AIFF files', () => {
    const notAiff = Buffer.alloc(100, 0);
    notAiff.write('NOTF', 0);
    assert.throws(() => decodeAiff(notAiff), /Not a FORM file/);
  });

  it('should handle silence', () => {
    const silence = new Float32Array(500);
    const aiffBuffer = createAiffBuffer(silence, 44100, 16);
    const decoded = decodeAiff(aiffBuffer);

    for (let i = 0; i < decoded.samples.length; i++) {
      assert.equal(decoded.samples[i], 0);
    }
  });
});
