/**
 * Audio feature extraction — RMS, peak, crest factor, zero-crossing rate,
 * spectral centroid, and one-shot vs loop classification.
 * Pure JavaScript, zero dependencies.
 */

import { fft, magnitude, hannWindow, padToPowerOf2 } from './fft.js';

/**
 * Calculate RMS (root mean square) level.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Find peak absolute amplitude.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function peak(samples) {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > max) max = abs;
  }
  return max;
}

/**
 * Crest factor = peak / RMS (measures transient-ness).
 * Higher values = more transient/percussive.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function crestFactor(samples) {
  const r = rms(samples);
  if (r === 0) return 0;
  return peak(samples) / r;
}

/**
 * Zero-crossing rate (crossings per second).
 * Higher values often indicate noise or percussion.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {number}
 */
export function zeroCrossingRate(samples, sampleRate) {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if ((samples[i] >= 0) !== (samples[i - 1] >= 0)) {
      crossings++;
    }
  }
  const durationSec = samples.length / sampleRate;
  return crossings / durationSec;
}

/**
 * Spectral centroid — the "center of mass" of the spectrum.
 * Higher values = brighter sound.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {number} Centroid frequency in Hz
 */
export function spectralCentroid(samples, sampleRate) {
  const padded = padToPowerOf2(hannWindow(samples));
  const result = fft(padded);
  const mag = magnitude(result);
  const N = padded.length;

  let weightedSum = 0;
  let totalMag = 0;
  for (let i = 0; i < mag.length; i++) {
    const freq = (i * sampleRate) / N;
    weightedSum += freq * mag[i];
    totalMag += mag[i];
  }

  return totalMag > 0 ? weightedSum / totalMag : 0;
}

/**
 * Classify a sample as one-shot or loop based on audio features.
 *
 * One-shots tend to:
 * - Be short (< 2 seconds)
 * - Have high crest factor (transient attack)
 * - Decay to silence at the end
 *
 * Loops tend to:
 * - Be longer
 * - Have sustained energy throughout
 * - Not decay to silence at the end
 *
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {'one-shot' | 'loop'}
 */
export function classifyType(samples, sampleRate) {
  const duration = samples.length / sampleRate;

  // Very short samples are almost always one-shots
  if (duration < 0.5) return 'one-shot';

  // Check if the tail decays to near-silence
  const tailLength = Math.min(Math.floor(samples.length * 0.1), Math.floor(sampleRate * 0.2));
  const tail = samples.slice(-tailLength);
  const tailRms = rms(tail);

  // Check the head energy
  const headLength = Math.min(Math.floor(samples.length * 0.1), Math.floor(sampleRate * 0.2));
  const head = samples.slice(0, headLength);
  const headRms = rms(head);

  // If tail is much quieter than head, it's decaying (one-shot)
  if (headRms > 0 && tailRms / headRms < 0.1) return 'one-shot';

  // Short-ish with high crest factor = percussive one-shot
  const cf = crestFactor(samples);
  if (duration < 2.0 && cf > 6) return 'one-shot';

  // Otherwise assume loop
  return 'loop';
}

/**
 * Extract all audio features for a sample.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {object}
 */
export function extractFeatures(samples, sampleRate) {
  return {
    duration: samples.length / sampleRate,
    rms: rms(samples),
    peak: peak(samples),
    crestFactor: crestFactor(samples),
    zeroCrossingRate: zeroCrossingRate(samples, sampleRate),
    spectralCentroid: spectralCentroid(samples, sampleRate),
    classification: classifyType(samples, sampleRate),
  };
}
