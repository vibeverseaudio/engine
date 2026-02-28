/**
 * Audio analyzer orchestrator — runs appropriate analyses based on sample characteristics.
 * Skips BPM for one-shots, skips key for percussion.
 */

import { extractFeatures } from './audio-features.js';
import { detectKey } from './key-detector.js';
import { detectBpm } from './bpm-detector.js';

// Instrument types that are percussive (no pitched key detection)
const PERCUSSIVE_TYPES = new Set(['kick', 'snare', 'hihat', 'clap', 'cymbal', 'percussion', 'drums', 'perc', 'tom', 'shaker', 'rim']);

/**
 * Run full analysis on an audio sample.
 * @param {Float32Array} samples - Mono audio data
 * @param {number} sampleRate
 * @param {{ type?: string, filenameHints?: object }} options
 * @returns {object} Analysis results
 */
export function analyzeAudio(samples, sampleRate, { type } = {}) {
  // Extract basic features
  const features = extractFeatures(samples, sampleRate);

  const result = {
    duration: features.duration,
    rms: features.rms,
    peak: features.peak,
    crestFactor: features.crestFactor,
    zeroCrossingRate: features.zeroCrossingRate,
    spectralCentroid: features.spectralCentroid,
    spectralRolloff: features.spectralRolloff,
    spectralFlatness: features.spectralFlatness,
    spectralBandwidth: features.spectralBandwidth,
    attackTime: features.attackTime,
    decayTime: features.decayTime,
    sustainLevel: features.sustainLevel,
    mfccMean: features.mfccMean,
    mfccVariance: features.mfccVariance,
    classification: features.classification,
    key: null,
    keyMode: null,
    keyConfidence: 0,
    bpm: null,
    bpmConfidence: 0,
  };

  const isPercussive = type && PERCUSSIVE_TYPES.has(type.toLowerCase());
  const isOneShot = features.classification === 'one-shot';

  // Key detection — skip for percussive samples (no meaningful pitch)
  if (!isPercussive && features.duration >= 0.2) {
    // Use a subset if the sample is very long (key is usually consistent)
    const maxSamples = Math.min(samples.length, sampleRate * 10);
    const subset = maxSamples < samples.length ? samples.slice(0, maxSamples) : samples;

    const keyResult = detectKey(subset, sampleRate);
    result.key = keyResult.key;
    result.keyMode = keyResult.mode;
    result.keyConfidence = keyResult.confidence;
  }

  // BPM detection — skip for one-shots (no rhythmic content)
  if (!isOneShot && features.duration >= 1.0) {
    const bpmResult = detectBpm(samples, sampleRate);
    result.bpm = bpmResult.bpm;
    result.bpmConfidence = bpmResult.confidence;
  }

  return result;
}
