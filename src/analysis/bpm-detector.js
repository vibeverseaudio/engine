/**
 * BPM detection using spectral flux onset detection → autocorrelation → peak picking.
 * Includes octave-error correction (common BPM detector pitfall).
 * Pure JavaScript, zero dependencies.
 */

import { fft, hannWindow } from './fft.js';

/**
 * Compute spectral flux (onset strength signal) from audio.
 * Spectral flux measures how much the spectrum changes between frames.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {Float32Array} Onset strength signal
 */
export function spectralFlux(samples, _sampleRate) {
  const frameSize = 1024;
  const hopSize = 512;
  const numFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;

  if (numFrames < 2) return new Float32Array(0);

  const flux = new Float32Array(numFrames);
  let prevMag = null;

  for (let frame = 0; frame < numFrames; frame++) {
    const start = frame * hopSize;
    const segment = new Float32Array(frameSize);
    for (let i = 0; i < frameSize; i++) {
      segment[i] = samples[start + i] || 0;
    }

    const windowed = hannWindow(segment);
    const result = fft(windowed);
    const halfN = frameSize / 2;

    // Compute magnitude spectrum
    const mag = new Float32Array(halfN);
    for (let i = 0; i < halfN; i++) {
      mag[i] = Math.sqrt(result.real[i] ** 2 + result.imag[i] ** 2);
    }

    // Spectral flux = sum of positive magnitude differences
    if (prevMag) {
      let sum = 0;
      for (let i = 0; i < halfN; i++) {
        const diff = mag[i] - prevMag[i];
        if (diff > 0) sum += diff;
      }
      flux[frame] = sum;
    }

    prevMag = mag;
  }

  return flux;
}

/**
 * Compute autocorrelation of a signal.
 * @param {Float32Array} signal
 * @param {number} maxLag
 * @returns {Float32Array}
 */
function autocorrelation(signal, maxLag) {
  const result = new Float32Array(maxLag);
  const N = signal.length;

  // Normalize signal
  let mean = 0;
  for (let i = 0; i < N; i++) mean += signal[i];
  mean /= N;

  for (let lag = 0; lag < maxLag; lag++) {
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < N - lag; i++) {
      sum += (signal[i] - mean) * (signal[i + lag] - mean);
      norm += (signal[i] - mean) ** 2;
    }
    result[lag] = norm > 0 ? sum / norm : 0;
  }

  return result;
}

/**
 * Detect BPM of an audio sample.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {{ minBpm?: number, maxBpm?: number, normalizeToDjRange?: boolean, djRangeMin?: number, djRangeMax?: number }} options
 * @returns {{ bpm: number, confidence: number }}
 */
export function detectBpm(samples, sampleRate, {
  minBpm = 60,
  maxBpm = 200,
  normalizeToDjRange = true,
  djRangeMin = 80,
  djRangeMax = 160,
} = {}) {
  // Compute onset strength signal
  const hopSize = 512;
  const flux = spectralFlux(samples, sampleRate);

  if (flux.length < 4) {
    return { bpm: 0, confidence: 0 };
  }

  // The onset signal's sample rate
  const onsetRate = sampleRate / hopSize;

  // Convert BPM range to lag range (in onset signal samples)
  const minLag = Math.floor((onsetRate * 60) / maxBpm);
  const maxLag = Math.ceil((onsetRate * 60) / minBpm);
  const clampedMaxLag = Math.min(maxLag, Math.floor(flux.length / 2));

  if (minLag >= clampedMaxLag) {
    return { bpm: 0, confidence: 0 };
  }

  // Autocorrelation of onset signal
  const acf = autocorrelation(flux, clampedMaxLag + 1);

  // Find peaks in the autocorrelation within our BPM range
  let bestLag = minLag;
  let bestVal = -Infinity;

  for (let lag = minLag; lag <= clampedMaxLag; lag++) {
    if (acf[lag] > bestVal) {
      bestVal = acf[lag];
      bestLag = lag;
    }
  }

  let bpm = (onsetRate * 60) / bestLag;

  // Octave-error correction: check if half or double BPM has a stronger signal
  const halfLag = bestLag * 2;
  const doubleLag = Math.round(bestLag / 2);

  if (halfLag < clampedMaxLag && acf[halfLag] > bestVal * 0.8) {
    // Half-time BPM is nearly as strong — prefer the higher BPM if it's in range
    const halfBpm = (onsetRate * 60) / halfLag;
    if (halfBpm >= minBpm) {
      // Keep the current BPM (which is the faster one) only if reasonable
    }
  }

  if (doubleLag >= minLag && acf[doubleLag] > bestVal * 0.9) {
    // Double-time has strong support — prefer it if within range
    const doubleBpm = (onsetRate * 60) / doubleLag;
    if (doubleBpm <= maxBpm && doubleBpm >= minBpm) {
      bpm = doubleBpm;
      bestVal = acf[doubleLag];
    }
  }

  // Optional human-DJ normalization: fold tempo by octaves into a target range.
  // This preserves "perceived tempo" conventions while allowing callers to disable it.
  if (normalizeToDjRange && djRangeMin > 0 && djRangeMax > djRangeMin) {
    while (bpm > djRangeMax && bpm / 2 >= minBpm) bpm /= 2;
    while (bpm < djRangeMin && bpm * 2 <= maxBpm) bpm *= 2;
  }

  // Round to nearest integer
  bpm = Math.round(bpm);

  // Confidence based on autocorrelation strength
  const confidence = Math.max(0, Math.min(1, bestVal));

  return { bpm, confidence };
}
