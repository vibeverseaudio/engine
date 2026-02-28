import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectKey } from '../src/analysis/key-detector.js';

const SAMPLE_RATE = 44100;

/** Generate a chord (multiple sine waves) for key detection testing. */
function generateChord(frequencies, duration, sampleRate = SAMPLE_RATE) {
  const N = Math.floor(sampleRate * duration);
  const samples = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let sum = 0;
    for (const freq of frequencies) {
      sum += Math.sin(2 * Math.PI * freq * i / sampleRate);
    }
    samples[i] = sum / frequencies.length;
  }
  return samples;
}

/** Note name to frequency (A4 = 440 Hz). */
function noteFreq(note, octave) {
  const semitones = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
  return 440 * Math.pow(2, (semitones[note] + (octave - 4) * 12) / 12);
}

describe('Key Detector', () => {
  it('should detect C major from a C major chord', () => {
    // C major triad: C4, E4, G4
    const chord = generateChord([
      noteFreq('C', 4),
      noteFreq('E', 4),
      noteFreq('G', 4),
    ], 2.0);

    const result = detectKey(chord, SAMPLE_RATE);
    assert.equal(result.key, 'C', `Expected C, got ${result.key}`);
    assert.equal(result.mode, 'major', `Expected major, got ${result.mode}`);
    assert.ok(result.confidence > 0.5, `Confidence too low: ${result.confidence}`);
  });

  it('should detect A minor from an A minor chord', () => {
    // A minor triad: A3, C4, E4
    const chord = generateChord([
      noteFreq('A', 3),
      noteFreq('C', 4),
      noteFreq('E', 4),
    ], 2.0);

    const result = detectKey(chord, SAMPLE_RATE);
    // A minor and C major are relative — either is acceptable
    const validKeys = result.mode === 'minor' ? ['A'] : ['C'];
    assert.ok(validKeys.includes(result.key) ||
      (result.key === 'A' && result.mode === 'minor') ||
      (result.key === 'C' && result.mode === 'major'),
      `Expected A minor or C major, got ${result.key} ${result.mode}`);
  });

  it('should detect G major from a G major chord', () => {
    const chord = generateChord([
      noteFreq('G', 3),
      noteFreq('B', 3),
      noteFreq('D', 4),
    ], 2.0);

    const result = detectKey(chord, SAMPLE_RATE);
    assert.equal(result.key, 'G', `Expected G, got ${result.key}`);
  });

  it('should return a confidence value between 0 and 1', () => {
    const chord = generateChord([noteFreq('C', 4)], 1.0);
    const result = detectKey(chord, SAMPLE_RATE);
    assert.ok(result.confidence >= 0, 'Confidence should be >= 0');
    assert.ok(result.confidence <= 1, 'Confidence should be <= 1');
  });
});
