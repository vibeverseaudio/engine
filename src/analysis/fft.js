/**
 * Radix-2 Cooley-Tukey FFT — iterative, in-place.
 * Pure JavaScript, zero dependencies.
 */

/**
 * Apply a Hann window to a signal.
 * @param {Float32Array} signal
 * @returns {Float32Array} Windowed copy
 */
export function hannWindow(signal) {
  const N = signal.length;
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    out[i] = signal[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  }
  return out;
}

/**
 * Apply a Hamming window to a signal.
 * @param {Float32Array} signal
 * @returns {Float32Array} Windowed copy
 */
export function hammingWindow(signal) {
  const N = signal.length;
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    out[i] = signal[i] * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (N - 1)));
  }
  return out;
}

/**
 * Compute the FFT of a real-valued signal.
 * Input length must be a power of 2.
 * @param {Float32Array} signal - Real input signal
 * @returns {{ real: Float32Array, imag: Float32Array }} Complex output
 */
export function fft(signal) {
  const N = signal.length;
  if (N & (N - 1)) {
    throw new Error(`FFT size must be a power of 2 (got ${N})`);
  }

  const real = new Float32Array(N);
  const imag = new Float32Array(N);

  // Bit-reversal permutation
  for (let i = 0; i < N; i++) {
    real[bitReverse(i, N)] = signal[i];
  }

  // Iterative Cooley-Tukey
  for (let size = 2; size <= N; size *= 2) {
    const halfSize = size / 2;
    const angle = -2 * Math.PI / size;

    for (let i = 0; i < N; i += size) {
      for (let j = 0; j < halfSize; j++) {
        const theta = angle * j;
        const tReal = Math.cos(theta) * real[i + j + halfSize] - Math.sin(theta) * imag[i + j + halfSize];
        const tImag = Math.sin(theta) * real[i + j + halfSize] + Math.cos(theta) * imag[i + j + halfSize];

        real[i + j + halfSize] = real[i + j] - tReal;
        imag[i + j + halfSize] = imag[i + j] - tImag;
        real[i + j] += tReal;
        imag[i + j] += tImag;
      }
    }
  }

  return { real, imag };
}

/**
 * Compute the magnitude spectrum from FFT output.
 * Returns only the first half (positive frequencies).
 * @param {{ real: Float32Array, imag: Float32Array }} fftResult
 * @returns {Float32Array} Magnitude spectrum (N/2 + 1 bins)
 */
export function magnitude(fftResult) {
  const N = fftResult.real.length;
  const halfN = N / 2 + 1;
  const mag = new Float32Array(halfN);
  for (let i = 0; i < halfN; i++) {
    mag[i] = Math.sqrt(fftResult.real[i] ** 2 + fftResult.imag[i] ** 2);
  }
  return mag;
}

/**
 * Compute the power spectrum (magnitude squared).
 * @param {{ real: Float32Array, imag: Float32Array }} fftResult
 * @returns {Float32Array} Power spectrum (N/2 + 1 bins)
 */
export function powerSpectrum(fftResult) {
  const N = fftResult.real.length;
  const halfN = N / 2 + 1;
  const power = new Float32Array(halfN);
  for (let i = 0; i < halfN; i++) {
    power[i] = fftResult.real[i] ** 2 + fftResult.imag[i] ** 2;
  }
  return power;
}

/**
 * Bit-reverse an integer for the FFT butterfly.
 */
function bitReverse(x, N) {
  const bits = Math.log2(N);
  let reversed = 0;
  for (let i = 0; i < bits; i++) {
    reversed = (reversed << 1) | (x & 1);
    x >>= 1;
  }
  return reversed;
}

/**
 * Pad or truncate a signal to the next power of 2.
 * @param {Float32Array} signal
 * @returns {Float32Array}
 */
export function padToPowerOf2(signal) {
  const N = signal.length;
  if ((N & (N - 1)) === 0) return signal;
  const nextPow2 = 1 << Math.ceil(Math.log2(N));
  const padded = new Float32Array(nextPow2);
  padded.set(signal);
  return padded;
}
