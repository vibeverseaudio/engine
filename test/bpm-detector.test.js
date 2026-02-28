import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectBpm } from '../src/analysis/bpm-detector.js';

const SAMPLE_RATE = 44100;

/**
 * Generate a click track at a given BPM for BPM detection testing.
 * Each click is a short transient burst.
 */
function generateClickTrack(bpm, durationSec, sampleRate = SAMPLE_RATE) {
  const N = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(N);
  const beatInterval = Math.floor((60 / bpm) * sampleRate);
  const clickLength = Math.floor(sampleRate * 0.005); // 5ms click

  for (let pos = 0; pos + clickLength < N; pos += beatInterval) {
    for (let i = 0; i < clickLength; i++) {
      samples[pos + i] = Math.exp(-i / (sampleRate * 0.001)) * 0.9;
    }
  }

  return samples;
}

describe('BPM Detector', () => {
  it('should detect 120 BPM', () => {
    const track = generateClickTrack(120, 8);
    const result = detectBpm(track, SAMPLE_RATE);
    assert.ok(Math.abs(result.bpm - 120) <= 3,
      `Expected ~120 BPM, got ${result.bpm}`);
  });

  it('should detect 100 BPM', () => {
    const track = generateClickTrack(100, 8);
    const result = detectBpm(track, SAMPLE_RATE);
    assert.ok(Math.abs(result.bpm - 100) <= 3,
      `Expected ~100 BPM, got ${result.bpm}`);
  });

  it('should detect 140 BPM', () => {
    const track = generateClickTrack(140, 8);
    const result = detectBpm(track, SAMPLE_RATE);
    assert.ok(Math.abs(result.bpm - 140) <= 5,
      `Expected ~140 BPM, got ${result.bpm}`);
  });

  it('should return 0 for very short signals', () => {
    const short = new Float32Array(1000);
    const result = detectBpm(short, SAMPLE_RATE);
    assert.equal(result.bpm, 0);
  });

  it('should return confidence between 0 and 1', () => {
    const track = generateClickTrack(120, 4);
    const result = detectBpm(track, SAMPLE_RATE);
    assert.ok(result.confidence >= 0, `Confidence should be >= 0, got ${result.confidence}`);
    assert.ok(result.confidence <= 1, `Confidence should be <= 1, got ${result.confidence}`);
  });
});
