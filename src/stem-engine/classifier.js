/**
 * Slice classifier — determines instrument type from audio features.
 * Uses a decision tree based on spectral centroid, crest factor,
 * zero-crossing rate, and duration.
 * Pure JavaScript, zero dependencies.
 */

import { rms, crestFactor, zeroCrossingRate, spectralCentroid } from '../analysis/audio-features.js';
import { detectKey } from '../analysis/key-detector.js';

/**
 * Classify an audio slice by instrument type.
 * @param {Float32Array} audio - Mono audio data
 * @param {number} sampleRate
 * @returns {{ type: string, subtype: string|null, confidence: number }}
 */
export function classifySlice(audio, sampleRate) {
  const duration = audio.length / sampleRate;
  const level = rms(audio);
  const crest = crestFactor(audio);
  const zcr = zeroCrossingRate(audio, sampleRate);

  // Need enough samples for spectral analysis
  let centroid = 0;
  if (audio.length >= 256) {
    centroid = spectralCentroid(audio, sampleRate);
  }

  // Very quiet — likely silence or bleed
  if (level < 0.005) {
    return { type: 'silence', subtype: null, confidence: 0.9 };
  }

  // Bass: low spectral centroid
  if (centroid > 0 && centroid < 200) {
    return { type: 'bass', subtype: 'sub', confidence: 0.7 };
  }

  // Percussive: high crest factor + short duration
  if (crest > 6 && duration < 0.3) {
    if (zcr > 3000) {
      return { type: 'hihat', subtype: 'closed', confidence: 0.7 };
    }
    if (centroid > 0 && centroid < 500) {
      return { type: 'kick', subtype: null, confidence: 0.7 };
    }
    return { type: 'snare', subtype: null, confidence: 0.5 };
  }

  // Percussive but longer (drum loop segment)
  if (crest > 4 && duration < 1.0 && zcr > 2000) {
    return { type: 'percussion', subtype: null, confidence: 0.5 };
  }

  // High frequency transient
  if (centroid > 2000 && duration < 1.0) {
    return { type: 'fx', subtype: 'transient', confidence: 0.4 };
  }

  // Try key detection for pitched content
  let keyResult = null;
  if (audio.length >= 4096) {
    keyResult = detectKey(audio, sampleRate);
  }

  if (keyResult && keyResult.confidence > 0.6) {
    // Pitched content detected
    if (zcr > 5000) {
      return { type: 'vocal', subtype: null, confidence: 0.4 };
    }
    if (centroid > 0 && centroid < 800) {
      if (duration > 2) {
        return { type: 'pad', subtype: null, confidence: 0.5 };
      }
      return { type: 'bass', subtype: 'melodic', confidence: 0.5 };
    }
    return { type: 'synth', subtype: 'lead', confidence: 0.5 };
  }

  // Long sustained energy — likely pad or loop
  if (duration > 2) {
    // Check if energy is steady (low crest = sustained)
    if (crest < 4) {
      return { type: 'pad', subtype: 'ambient', confidence: 0.4 };
    }
    return { type: 'loop', subtype: null, confidence: 0.3 };
  }

  return { type: 'unknown', subtype: null, confidence: 0.1 };
}
