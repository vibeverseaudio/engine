/**
 * Musical key detection using STFT → chromagram → Krumhansl-Schmuckler algorithm.
 * Correlates chroma energy against 24 major/minor key profiles.
 * Pure JavaScript, zero dependencies.
 */

import { fft, hannWindow } from './fft.js';

// Krumhansl-Kessler key profiles (perceptual weightings per pitch class)
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * Compute a chromagram from audio samples using STFT.
 * Maps FFT bin magnitudes to 12 pitch classes (C through B).
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {Float32Array} 12-element chroma vector (energy per pitch class)
 */
function computeChromagram(samples, sampleRate) {
  const chroma = new Float32Array(12);
  const windowSize = 4096;
  const hopSize = 2048;
  let windowCount = 0;

  for (let start = 0; start + windowSize <= samples.length; start += hopSize) {
    // Extract and window the frame
    const frame = new Float32Array(windowSize);
    for (let i = 0; i < windowSize; i++) {
      frame[i] = samples[start + i];
    }
    const windowed = hannWindow(frame);

    // FFT
    const result = fft(windowed);
    const halfN = windowSize / 2;

    // Map each FFT bin to a pitch class
    for (let bin = 1; bin < halfN; bin++) {
      const freq = (bin * sampleRate) / windowSize;
      // Only consider musically relevant frequencies (50 Hz to 5000 Hz)
      if (freq < 50 || freq > 5000) continue;

      const mag = Math.sqrt(result.real[bin] ** 2 + result.imag[bin] ** 2);

      // Convert frequency to pitch class
      // MIDI note = 69 + 12 * log2(freq / 440)
      const midiNote = 69 + 12 * Math.log2(freq / 440);
      const pitchClass = Math.round(midiNote) % 12;
      const normalizedPitchClass = ((pitchClass % 12) + 12) % 12;

      chroma[normalizedPitchClass] += mag * mag; // Use power for better discrimination
    }

    windowCount++;
  }

  // Normalize
  if (windowCount > 0) {
    let maxVal = 0;
    for (let i = 0; i < 12; i++) {
      if (chroma[i] > maxVal) maxVal = chroma[i];
    }
    if (maxVal > 0) {
      for (let i = 0; i < 12; i++) {
        chroma[i] /= maxVal;
      }
    }
  }

  return chroma;
}

/**
 * Pearson correlation coefficient between two arrays.
 */
function pearsonCorrelation(a, b) {
  const n = a.length;
  let sumA = 0, sumB = 0, sumAB = 0, sumA2 = 0, sumB2 = 0;

  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
    sumAB += a[i] * b[i];
    sumA2 += a[i] * a[i];
    sumB2 += b[i] * b[i];
  }

  const num = n * sumAB - sumA * sumB;
  const den = Math.sqrt((n * sumA2 - sumA * sumA) * (n * sumB2 - sumB * sumB));
  return den === 0 ? 0 : num / den;
}

/**
 * Rotate an array by n positions (for transposing key profiles).
 */
function rotate(arr, n) {
  const len = arr.length;
  const result = new Array(len);
  for (let i = 0; i < len; i++) {
    result[i] = arr[((i - n) % len + len) % len];
  }
  return result;
}

/**
 * Detect the musical key of an audio sample.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {{ key: string, mode: string, confidence: number }}
 */
export function detectKey(samples, sampleRate) {
  const chroma = computeChromagram(samples, sampleRate);

  let bestKey = 'C';
  let bestMode = 'major';
  let bestCorrelation = -Infinity;

  // Test all 24 keys (12 major + 12 minor)
  for (let i = 0; i < 12; i++) {
    const majorProfile = rotate(MAJOR_PROFILE, i);
    const minorProfile = rotate(MINOR_PROFILE, i);

    const majorCorr = pearsonCorrelation(Array.from(chroma), majorProfile);
    const minorCorr = pearsonCorrelation(Array.from(chroma), minorProfile);

    if (majorCorr > bestCorrelation) {
      bestCorrelation = majorCorr;
      bestKey = NOTE_NAMES[i];
      bestMode = 'major';
    }
    if (minorCorr > bestCorrelation) {
      bestCorrelation = minorCorr;
      bestKey = NOTE_NAMES[i];
      bestMode = 'minor';
    }
  }

  // Confidence is the correlation value mapped to 0-1 range
  // Pearson correlation ranges from -1 to 1, but strong keys are typically > 0.5
  const confidence = Math.max(0, Math.min(1, (bestCorrelation + 1) / 2));

  return { key: bestKey, mode: bestMode, confidence };
}
