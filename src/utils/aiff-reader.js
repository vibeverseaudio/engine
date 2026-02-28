/**
 * Pure JavaScript AIFF/AIFF-C file decoder — no dependencies.
 * Reads Logic Pro .aif files into a mono Float32Array.
 * Handles the 80-bit IEEE 754 extended precision sample rate format.
 */

/**
 * Decode an 80-bit IEEE 754 extended precision float (big-endian).
 * Used for the sample rate field in AIFF files.
 * @param {Buffer} buffer
 * @param {number} offset
 * @returns {number}
 */
function readExtended80(buffer, offset) {
  // 80-bit extended: 1 sign, 15 exponent, 64 mantissa (explicit integer bit)
  const sign = (buffer[offset] >> 7) & 1;
  const exponent = ((buffer[offset] & 0x7F) << 8) | buffer[offset + 1];
  // Read 64-bit mantissa as two 32-bit values
  const hi = buffer.readUInt32BE(offset + 2);
  const lo = buffer.readUInt32BE(offset + 6);

  if (exponent === 0 && hi === 0 && lo === 0) return 0;
  if (exponent === 0x7FFF) return sign ? -Infinity : Infinity;

  // Bias is 16383 for 80-bit extended
  const e = exponent - 16383;
  // The mantissa has an explicit integer bit (bit 63)
  const mantissa = hi * Math.pow(2, -31) + lo * Math.pow(2, -63);
  const value = mantissa * Math.pow(2, e);
  return sign ? -value : value;
}

/**
 * Decode an AIFF or AIFF-C file buffer into audio data.
 * @param {Buffer} buffer - Raw file contents
 * @returns {{ sampleRate: number, channels: number, bitDepth: number, samples: Float32Array }}
 */
export function decodeAiff(buffer) {
  if (buffer.length < 12) {
    throw new Error('File too small to be a valid AIFF');
  }

  const form = buffer.toString('ascii', 0, 4);
  if (form !== 'FORM') {
    throw new Error(`Not a FORM file (got "${form}")`);
  }

  const type = buffer.toString('ascii', 8, 12);
  if (type !== 'AIFF' && type !== 'AIFC') {
    throw new Error(`Not an AIFF file (got "${type}")`);
  }

  const isCompressed = type === 'AIFC';

  let commChunk = null;
  let ssndChunk = null;
  let compressionType = 'NONE';

  // Parse chunks
  let offset = 12;
  while (offset < buffer.length - 8) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32BE(offset + 4);
    offset += 8;

    if (chunkId === 'COMM') {
      const channels = buffer.readInt16BE(offset);
      const numFrames = buffer.readUInt32BE(offset + 2);
      const bitDepth = buffer.readInt16BE(offset + 6);
      const sampleRate = readExtended80(buffer, offset + 8);

      if (isCompressed && chunkSize >= 22) {
        compressionType = buffer.toString('ascii', offset + 18, offset + 22);
      }

      commChunk = { channels, numFrames, bitDepth, sampleRate };
    } else if (chunkId === 'SSND') {
      const ssndOffset = buffer.readUInt32BE(offset);
      const blockSize = buffer.readUInt32BE(offset + 4);
      ssndChunk = {
        dataOffset: offset + 8 + ssndOffset,
        blockSize,
        size: chunkSize,
      };
    }

    // Chunks are padded to even size
    offset += chunkSize + (chunkSize % 2);
  }

  if (!commChunk) throw new Error('No COMM chunk found');
  if (!ssndChunk) throw new Error('No SSND chunk found');

  // Only support uncompressed PCM
  if (isCompressed && compressionType !== 'NONE' && compressionType !== 'sowt') {
    throw new Error(`Unsupported AIFF-C compression: ${compressionType}`);
  }

  const { channels, numFrames, bitDepth, sampleRate } = commChunk;
  const bytesPerSample = Math.ceil(bitDepth / 8);
  const isSowt = compressionType === 'sowt'; // Little-endian PCM (Logic Pro)

  // Decode samples
  const channelData = Array.from({ length: channels }, () => new Float32Array(numFrames));
  let pos = ssndChunk.dataOffset;

  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let sample;

      if (bitDepth === 16) {
        sample = isSowt
          ? buffer.readInt16LE(pos) / 32768
          : buffer.readInt16BE(pos) / 32768;
      } else if (bitDepth === 24) {
        let val;
        if (isSowt) {
          const b0 = buffer[pos];
          const b1 = buffer[pos + 1];
          const b2 = buffer[pos + 2];
          val = (b2 << 16) | (b1 << 8) | b0;
        } else {
          const b0 = buffer[pos];
          const b1 = buffer[pos + 1];
          const b2 = buffer[pos + 2];
          val = (b0 << 16) | (b1 << 8) | b2;
        }
        if (val >= 0x800000) val -= 0x1000000;
        sample = val / 8388608;
      } else if (bitDepth === 32) {
        sample = isSowt
          ? buffer.readInt32LE(pos) / 2147483648
          : buffer.readInt32BE(pos) / 2147483648;
      } else if (bitDepth === 8) {
        // AIFF 8-bit is signed, not unsigned like WAV
        sample = buffer.readInt8(pos) / 128;
      } else {
        throw new Error(`Unsupported AIFF bit depth: ${bitDepth}`);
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
    samples = new Float32Array(numFrames);
    for (let i = 0; i < numFrames; i++) {
      let sum = 0;
      for (let ch = 0; ch < channels; ch++) {
        sum += channelData[ch][i];
      }
      samples[i] = sum / channels;
    }
  }

  return { sampleRate, channels, bitDepth, samples };
}
