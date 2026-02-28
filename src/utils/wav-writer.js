/**
 * Pure JavaScript WAV file writer - no dependencies.
 * Generates valid 16-bit PCM WAV files that any DAW can import.
 */

export class WavWriter {
  constructor(sampleRate = 44100, channels = 2, bitDepth = 16) {
    this.sampleRate = sampleRate;
    this.channels = channels;
    this.bitDepth = bitDepth;
  }

  /**
   * Convert float audio data (-1.0 to 1.0) to a WAV file buffer.
   * @param {Float32Array|Float32Array[]} audioData - Mono array or array of channel arrays
   * @returns {Buffer} Complete WAV file as a Node.js Buffer
   */
  encode(audioData) {
    // Normalize input to array of channels
    let channelData;
    if (Array.isArray(audioData) && audioData[0] instanceof Float32Array) {
      channelData = audioData;
    } else if (audioData instanceof Float32Array) {
      // Mono input - duplicate to stereo if needed
      channelData = this.channels === 2
        ? [audioData, audioData]
        : [audioData];
    } else {
      throw new Error('audioData must be a Float32Array or array of Float32Arrays');
    }

    const numSamples = channelData[0].length;
    const bytesPerSample = this.bitDepth / 8;
    const dataSize = numSamples * this.channels * bytesPerSample;
    const fileSize = 44 + dataSize; // 44 byte header + data

    const buffer = Buffer.alloc(fileSize);
    let offset = 0;

    // RIFF header
    buffer.write('RIFF', offset); offset += 4;
    buffer.writeUInt32LE(fileSize - 8, offset); offset += 4;
    buffer.write('WAVE', offset); offset += 4;

    // fmt chunk
    buffer.write('fmt ', offset); offset += 4;
    buffer.writeUInt32LE(16, offset); offset += 4; // chunk size
    buffer.writeUInt16LE(1, offset); offset += 2;  // PCM format
    buffer.writeUInt16LE(this.channels, offset); offset += 2;
    buffer.writeUInt32LE(this.sampleRate, offset); offset += 4;
    buffer.writeUInt32LE(this.sampleRate * this.channels * bytesPerSample, offset); offset += 4; // byte rate
    buffer.writeUInt16LE(this.channels * bytesPerSample, offset); offset += 2; // block align
    buffer.writeUInt16LE(this.bitDepth, offset); offset += 2;

    // data chunk
    buffer.write('data', offset); offset += 4;
    buffer.writeUInt32LE(dataSize, offset); offset += 4;

    // Interleave and write sample data
    for (let i = 0; i < numSamples; i++) {
      for (let ch = 0; ch < this.channels; ch++) {
        const sample = Math.max(-1, Math.min(1, channelData[ch][i] || 0));
        const intSample = Math.round(sample * 32767);
        buffer.writeInt16LE(intSample, offset);
        offset += 2;
      }
    }

    return buffer;
  }

  /**
   * Create a silent buffer of given duration.
   */
  silence(durationSec) {
    const numSamples = Math.floor(this.sampleRate * durationSec);
    return new Float32Array(numSamples);
  }

  /**
   * Mix multiple audio buffers together (summing with gain).
   */
  static mix(buffers, gains = null) {
    const maxLen = Math.max(...buffers.map(b => b.length));
    const output = new Float32Array(maxLen);

    for (let i = 0; i < buffers.length; i++) {
      const gain = gains ? gains[i] : 1 / buffers.length;
      const buf = buffers[i];
      for (let j = 0; j < buf.length; j++) {
        output[j] += buf[j] * gain;
      }
    }

    // Soft clip to prevent distortion
    for (let i = 0; i < output.length; i++) {
      output[i] = Math.tanh(output[i]);
    }

    return output;
  }

  /**
   * Concatenate audio buffers in sequence.
   */
  static concat(...buffers) {
    const totalLen = buffers.reduce((sum, b) => sum + b.length, 0);
    const output = new Float32Array(totalLen);
    let offset = 0;
    for (const buf of buffers) {
      output.set(buf, offset);
      offset += buf.length;
    }
    return output;
  }

  /**
   * Place audio at a specific sample offset within a larger buffer.
   */
  static overlay(target, source, offsetSamples, gain = 1.0) {
    for (let i = 0; i < source.length && (i + offsetSamples) < target.length; i++) {
      target[i + offsetSamples] += source[i] * gain;
    }
    return target;
  }
}
