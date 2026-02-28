/**
 * Stem slicer — onset detection and audio slicing.
 * Uses spectral flux for onset detection, then cuts audio at onset points.
 * Pure JavaScript, zero dependencies.
 */

import { spectralFlux } from '../analysis/bpm-detector.js';
import { rms } from '../analysis/audio-features.js';
import { WavWriter } from '../utils/wav-writer.js';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

/**
 * Detect onsets (transient attack points) in audio.
 * @param {Float32Array} samples - Mono audio data
 * @param {number} sampleRate
 * @param {object} opts
 * @param {number} opts.sensitivity - 0-1, higher = more onsets (default 0.5)
 * @param {number} opts.minGap - Minimum gap between onsets in seconds (default 0.05)
 * @returns {{ position: number, strength: number }[]}
 */
export function detectOnsets(samples, sampleRate, {
  sensitivity = 0.5,
  minGap = 0.05,
} = {}) {
  const hopSize = 512;
  const flux = spectralFlux(samples, sampleRate);

  if (flux.length < 4) return [];

  // Smooth with moving average to reduce noise
  const smoothSize = 5;
  const smoothed = new Float32Array(flux.length);
  for (let i = 0; i < flux.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - smoothSize); j <= Math.min(flux.length - 1, i + smoothSize); j++) {
      sum += flux[j];
      count++;
    }
    smoothed[i] = sum / count;
  }

  // Compute adaptive threshold: mean + k * stddev
  let mean = 0;
  for (let i = 0; i < smoothed.length; i++) mean += smoothed[i];
  mean /= smoothed.length;

  let variance = 0;
  for (let i = 0; i < smoothed.length; i++) {
    variance += (smoothed[i] - mean) ** 2;
  }
  const stddev = Math.sqrt(variance / smoothed.length);

  // k ranges from 0.5 (high sensitivity) to 2.0 (low sensitivity)
  const k = 0.5 + (1 - sensitivity) * 1.5;
  const threshold = mean + k * stddev;

  // Peak-pick: find local maxima above threshold
  const minGapFrames = Math.floor((minGap * sampleRate) / hopSize);
  const onsets = [];
  let lastOnsetFrame = -minGapFrames - 1;

  // Normalize strengths
  let maxFlux = 0;
  for (let i = 0; i < smoothed.length; i++) {
    if (smoothed[i] > maxFlux) maxFlux = smoothed[i];
  }

  for (let i = 1; i < smoothed.length - 1; i++) {
    if (smoothed[i] > threshold &&
        smoothed[i] > smoothed[i - 1] &&
        smoothed[i] >= smoothed[i + 1] &&
        (i - lastOnsetFrame) >= minGapFrames) {
      onsets.push({
        position: i * hopSize,
        strength: maxFlux > 0 ? smoothed[i] / maxFlux : 0,
      });
      lastOnsetFrame = i;
    }
  }

  return onsets;
}

/**
 * Slice audio at onset points into individual segments.
 * @param {Float32Array} samples - Mono audio data
 * @param {number} sampleRate
 * @param {{ position: number, strength: number }[]} onsets
 * @param {object} opts
 * @param {number} opts.minSliceDuration - Minimum slice length in seconds (default 0.05)
 * @param {number} opts.maxSliceDuration - Maximum slice length in seconds (default 8.0)
 * @param {number} opts.silenceThreshold - RMS below this = silence (default 0.01)
 * @returns {{ audio: Float32Array, start: number, end: number, duration: number }[]}
 */
export function sliceStem(samples, sampleRate, onsets, {
  minSliceDuration = 0.05,
  maxSliceDuration = 8.0,
  silenceThreshold = 0.01,
} = {}) {
  if (onsets.length === 0) return [];

  const minSamples = Math.floor(minSliceDuration * sampleRate);
  const maxSamples = Math.floor(maxSliceDuration * sampleRate);
  const fadeInLen = Math.floor(0.005 * sampleRate); // 5ms fade-in
  const fadeOutLen = Math.floor(0.02 * sampleRate);  // 20ms fade-out

  const slices = [];

  for (let i = 0; i < onsets.length; i++) {
    const start = onsets[i].position;
    const end = i < onsets.length - 1
      ? Math.min(onsets[i + 1].position, start + maxSamples)
      : Math.min(samples.length, start + maxSamples);

    const length = end - start;
    if (length < minSamples) continue;

    // Extract slice
    const audio = new Float32Array(length);
    for (let j = 0; j < length; j++) {
      let gain = 1.0;
      // Fade-in
      if (j < fadeInLen) gain = j / fadeInLen;
      // Fade-out
      if (j >= length - fadeOutLen) gain = (length - j) / fadeOutLen;
      audio[j] = (samples[start + j] || 0) * gain;
    }

    // Skip near-silence slices
    if (rms(audio) < silenceThreshold) continue;

    slices.push({
      audio,
      start,
      end,
      duration: length / sampleRate,
    });
  }

  return slices;
}

/**
 * Export slices as individual WAV files.
 * @param {{ audio: Float32Array, start: number, end: number, duration: number, type?: string }[]} slices
 * @param {string} outputDir
 * @param {string} baseName
 * @param {number} sampleRate
 * @returns {Promise<string[]>} Paths to exported files
 */
export async function exportSlices(slices, outputDir, baseName, sampleRate) {
  await mkdir(outputDir, { recursive: true });
  const writer = new WavWriter(sampleRate, 1);
  const paths = [];

  for (let i = 0; i < slices.length; i++) {
    const slice = slices[i];
    const typeSuffix = slice.type || 'slice';
    const filename = `${baseName}_${String(i).padStart(3, '0')}_${typeSuffix}.wav`;
    const filePath = join(outputDir, filename);
    const wavBuffer = writer.encode(slice.audio);
    await writeFile(filePath, wavBuffer);
    paths.push(filePath);
  }

  return paths;
}
