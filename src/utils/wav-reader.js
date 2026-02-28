/**
 * Pure JavaScript WAV file decoder — no dependencies.
 * Reads 16-bit PCM, 24-bit PCM, and 32-bit float WAV files
 * into a mono Float32Array suitable for audio analysis.
 */

/**
 * Decode a WAV file buffer into audio data.
 * @param {Buffer} buffer - Raw file contents
 * @returns {{ sampleRate: number, channels: number, bitDepth: number, samples: Float32Array }}
 */
export function decodeWav(buffer) {
  if (buffer.length < 44) {
    throw new Error('File too small to be a valid WAV');
  }

  const riff = buffer.toString('ascii', 0, 4);
  if (riff !== 'RIFF') {
    throw new Error(`Not a RIFF file (got "${riff}")`);
  }

  const wave = buffer.toString('ascii', 8, 12);
  if (wave !== 'WAVE') {
    throw new Error(`Not a WAVE file (got "${wave}")`);
  }

  // Parse chunks — scan for fmt and data, skip JUNK and others
  let offset = 12;
  let fmt = null;
  let dataChunk = null;

  while (offset < buffer.length - 8) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    offset += 8;

    if (chunkId === 'fmt ') {
      const audioFormat = buffer.readUInt16LE(offset);
      const channels = buffer.readUInt16LE(offset + 2);
      const sampleRate = buffer.readUInt32LE(offset + 4);
      const bitDepth = buffer.readUInt16LE(offset + 14);

      if (audioFormat !== 1 && audioFormat !== 3) {
        throw new Error(`Unsupported WAV format: ${audioFormat} (only PCM=1 and IEEE float=3 supported)`);
      }

      fmt = { audioFormat, channels, sampleRate, bitDepth };
    } else if (chunkId === 'data') {
      dataChunk = { offset, size: chunkSize };
    }

    // Move to next chunk (chunks are word-aligned)
    offset += chunkSize + (chunkSize % 2);
  }

  if (!fmt) throw new Error('No fmt chunk found');
  if (!dataChunk) throw new Error('No data chunk found');

  const { audioFormat, channels, sampleRate, bitDepth } = fmt;
  const bytesPerSample = bitDepth / 8;
  const totalSamples = Math.floor(dataChunk.size / (bytesPerSample * channels));

  // Decode samples into per-channel Float32Arrays
  const channelData = Array.from({ length: channels }, () => new Float32Array(totalSamples));
  let pos = dataChunk.offset;

  for (let i = 0; i < totalSamples; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let sample;

      if (audioFormat === 3) {
        // IEEE 32-bit float
        sample = buffer.readFloatLE(pos);
      } else if (bitDepth === 16) {
        sample = buffer.readInt16LE(pos) / 32768;
      } else if (bitDepth === 24) {
        // 24-bit signed integer (little-endian)
        const b0 = buffer[pos];
        const b1 = buffer[pos + 1];
        const b2 = buffer[pos + 2];
        let val = (b2 << 16) | (b1 << 8) | b0;
        if (val >= 0x800000) val -= 0x1000000; // sign extend
        sample = val / 8388608; // 2^23
      } else if (bitDepth === 8) {
        sample = (buffer[pos] - 128) / 128;
      } else {
        throw new Error(`Unsupported bit depth: ${bitDepth}`);
      }

      channelData[ch][i] = sample;
      pos += bytesPerSample;
    }
  }

  // Mix down to mono
  let samples;
  if (channels === 1) {
    samples = channelData[0];
  } else {
    samples = new Float32Array(totalSamples);
    for (let i = 0; i < totalSamples; i++) {
      let sum = 0;
      for (let ch = 0; ch < channels; ch++) {
        sum += channelData[ch][i];
      }
      samples[i] = sum / channels;
    }
  }

  return { sampleRate, channels, bitDepth, samples };
}
