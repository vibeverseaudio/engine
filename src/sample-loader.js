/**
 * Sample loader — bridges catalog metadata with composer audio needs.
 * Loads, caches, pitch-shifts, time-stretches, and normalizes samples.
 */

import { readFile } from 'fs/promises';
import { extname } from 'path';
import { decodeWav } from './utils/wav-reader.js';
import { decodeAiff } from './utils/aiff-reader.js';
import { pitchShift, timeStretch, SAMPLE_RATE } from './generator.js';
import { pitchShiftRatio } from './utils/music-theory.js';

const MAX_CACHE_SIZE = 50;
const audioCache = new Map();

/**
 * Load audio data for a catalog sample entry.
 * Returns mono Float32Array, reading from disk if not cached.
 * @param {object} sample - Catalog entry with filePath
 * @returns {Promise<Float32Array>}
 */
export async function loadSampleAudio(sample) {
  if (audioCache.has(sample.id)) {
    return audioCache.get(sample.id);
  }

  const buffer = await readFile(sample.filePath);
  const ext = extname(sample.filePath).toLowerCase();

  let decoded;
  if (ext === '.wav') {
    decoded = decodeWav(buffer);
  } else if (ext === '.aif' || ext === '.aiff') {
    decoded = decodeAiff(buffer);
  } else {
    throw new Error(`Unsupported format: ${ext}`);
  }

  // Resample if needed (most samples are 44100, but some may differ)
  let samples = decoded.samples;
  if (decoded.sampleRate !== SAMPLE_RATE && decoded.sampleRate > 0) {
    const ratio = decoded.sampleRate / SAMPLE_RATE;
    samples = pitchShift(samples, ratio);
  }

  // Evict oldest entries if cache is full
  if (audioCache.size >= MAX_CACHE_SIZE) {
    const firstKey = audioCache.keys().next().value;
    audioCache.delete(firstKey);
  }

  audioCache.set(sample.id, samples);
  return samples;
}

/**
 * Pitch-shift a sample from one key to another.
 * @param {Float32Array} audioData
 * @param {string} fromKey - Original key (e.g., 'C')
 * @param {string} toKey - Target key (e.g., 'G')
 * @returns {Float32Array}
 */
export function transposeSample(audioData, fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return audioData;
  const ratio = pitchShiftRatio(fromKey, toKey);
  if (Math.abs(ratio - 1.0) < 0.001) return audioData;
  return pitchShift(audioData, ratio);
}

/**
 * Fit a sample to a target duration in samples.
 * - Within 10%: use as-is
 * - Sample longer: truncate with fade-out
 * - Sample much shorter or longer: time-stretch
 * @param {Float32Array} audioData
 * @param {number} targetSamples
 * @returns {Float32Array}
 */
export function fitToLength(audioData, targetSamples) {
  const ratio = audioData.length / targetSamples;

  // Close enough — use as-is
  if (ratio > 0.9 && ratio < 1.1) {
    if (audioData.length > targetSamples) {
      return truncateWithFade(audioData, targetSamples);
    }
    // Slightly short — pad with silence
    const padded = new Float32Array(targetSamples);
    padded.set(audioData);
    return padded;
  }

  // Sample is longer — truncate with fade-out
  if (ratio > 1.1 && ratio < 3.0) {
    return truncateWithFade(audioData, targetSamples);
  }

  // Significant mismatch — time-stretch
  const stretchRatio = targetSamples / audioData.length;
  return timeStretch(audioData, stretchRatio);
}

/**
 * Truncate audio with a short fade-out at the end.
 */
function truncateWithFade(audioData, targetSamples) {
  const output = new Float32Array(targetSamples);
  const fadeLen = Math.min(Math.floor(SAMPLE_RATE * 0.02), Math.floor(targetSamples * 0.1));

  for (let i = 0; i < targetSamples; i++) {
    let gain = 1.0;
    if (i >= targetSamples - fadeLen) {
      gain = (targetSamples - i) / fadeLen;
    }
    output[i] = (audioData[i] || 0) * gain;
  }
  return output;
}

/**
 * Normalize peak amplitude to a target level.
 * @param {Float32Array} audioData
 * @param {number} targetPeak - Target peak (0-1, default 0.9)
 * @returns {Float32Array}
 */
export function normalizeSample(audioData, targetPeak = 0.9) {
  let maxAbs = 0;
  for (let i = 0; i < audioData.length; i++) {
    const abs = Math.abs(audioData[i]);
    if (abs > maxAbs) maxAbs = abs;
  }

  if (maxAbs === 0 || Math.abs(maxAbs - targetPeak) < 0.01) return audioData;

  const gain = targetPeak / maxAbs;
  const output = new Float32Array(audioData.length);
  for (let i = 0; i < audioData.length; i++) {
    output[i] = audioData[i] * gain;
  }
  return output;
}

/**
 * Clear the audio cache (call after composition completes).
 */
export function clearCache() {
  audioCache.clear();
}
