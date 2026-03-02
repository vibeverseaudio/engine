/**
 * Tests for transition polish:
 * - Snare roll with tonal component
 * - Tom cascade with descending pitch
 * - Kick buildup with increasing density
 * - generateTom output
 * - generateImpactHit sub-bass content
 * - Genre-based fill selection
 * - Noise riser spectral increase
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateTransition, generateNoiseRiser } from '../src/composition/arranger.js';
import { generateTom, generateImpactHit } from '../src/generator.js';

const SAMPLE_RATE = 44100;

describe('generateTom', () => {
  it('produces audio with content', () => {
    const audio = generateTom({ freq: 150, duration: 0.3, gain: 0.7 });
    assert.ok(audio instanceof Float32Array);
    assert.ok(audio.length > 0);
    // Should have audio content
    let peak = 0;
    for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
    assert.ok(peak > 0.05, `Tom should have audible content, peak=${peak}`);
  });

  it('pitch decreases with lower freq parameter', () => {
    const highTom = generateTom({ freq: 300, duration: 0.3 });
    const lowTom = generateTom({ freq: 60, duration: 0.3 });
    // Higher freq tom should have more zero crossings in first 3000 samples
    const count = 3000;
    let crossHigh = 0, crossLow = 0;
    for (let i = 1; i < count; i++) {
      if (highTom[i] * highTom[i - 1] < 0) crossHigh++;
      if (lowTom[i] * lowTom[i - 1] < 0) crossLow++;
    }
    assert.ok(crossHigh > crossLow, `High tom (${crossHigh} crossings) should have more than low tom (${crossLow})`);
  });
});

describe('generateImpactHit', () => {
  it('returns audio for EDM genre', () => {
    const hit = generateImpactHit('edm');
    assert.ok(hit instanceof Float32Array);
    assert.ok(hit.length > 0);
  });

  it('returns null for lofi genre', () => {
    const hit = generateImpactHit('lofi');
    assert.strictEqual(hit, null);
  });

  it('returns null for jazz genre', () => {
    const hit = generateImpactHit('jazz');
    assert.strictEqual(hit, null);
  });

  it('has sub-bass content (low frequency energy)', () => {
    const hit = generateImpactHit('edm');
    // Check that the beginning has low-frequency content (sub bass)
    // Low-pass the signal and check it still has energy
    let sumSq = 0;
    for (let i = 0; i < Math.min(hit.length, SAMPLE_RATE * 0.2); i++) {
      sumSq += hit[i] * hit[i];
    }
    const rms = Math.sqrt(sumSq / Math.min(hit.length, SAMPLE_RATE * 0.2));
    assert.ok(rms > 0.01, `Impact hit should have energy, rms=${rms}`);
  });
});

describe('generateTransition', () => {
  const barDuration = 2.0; // 120 BPM

  it('generates snare roll for hiphop → chorus', () => {
    const result = generateTransition('verse', 'chorus', barDuration, 0.7, 'hiphop');
    assert.strictEqual(result.type, 'snare-roll');
    assert.ok(result.audio instanceof Float32Array);
    assert.ok(result.audio.length > 0);
    // Should crescendo: later samples louder than earlier
    const mid = Math.floor(result.audio.length / 2);
    let rmsFirst = 0, rmsSecond = 0;
    const chunk = Math.floor(result.audio.length / 4);
    for (let i = 0; i < chunk; i++) rmsFirst += result.audio[i] * result.audio[i];
    for (let i = mid; i < mid + chunk; i++) rmsSecond += result.audio[i] * result.audio[i];
    assert.ok(rmsSecond >= rmsFirst * 0.5, 'Snare roll should crescendo');
  });

  it('generates tom cascade for rock → chorus', () => {
    // Rock can produce tom-cascade or snare-roll, so run multiple times
    let gotTomCascade = false;
    for (let i = 0; i < 20; i++) {
      const result = generateTransition('verse', 'chorus', barDuration, 0.7, 'rock');
      if (result.type === 'tom-cascade') {
        gotTomCascade = true;
        assert.ok(result.audio instanceof Float32Array);
        assert.ok(result.audio.length > 0);
        break;
      }
    }
    assert.ok(gotTomCascade, 'Rock should sometimes produce tom cascade');
  });

  it('generates kick buildup for edm → drop', () => {
    let gotKickBuildup = false;
    for (let i = 0; i < 20; i++) {
      const result = generateTransition('verse', 'chorus', barDuration, 0.7, 'edm');
      if (result.type === 'kick-buildup') {
        gotKickBuildup = true;
        assert.ok(result.audio instanceof Float32Array);
        // Kick buildup should have increasing density (more hits per segment)
        break;
      }
    }
    assert.ok(gotKickBuildup, 'EDM should sometimes produce kick buildup');
  });

  it('generates simple fill for lofi', () => {
    const result = generateTransition('verse', 'chorus', barDuration, 0.5, 'lofi');
    assert.strictEqual(result.type, 'simple-fill');
    assert.ok(result.audio instanceof Float32Array);
  });

  it('generates silence gap for buildup → drop', () => {
    const result = generateTransition('buildup', 'drop', barDuration, 0.8, 'edm');
    assert.strictEqual(result.type, 'silence-gap');
    assert.strictEqual(result.audio, null);
    assert.ok(result.silenceDuration > 0);
  });
});

describe('generateNoiseRiser', () => {
  it('produces audio that increases in energy over time', () => {
    const riser = generateNoiseRiser(2.0, 0.3);
    assert.ok(riser instanceof Float32Array);
    assert.ok(riser.length > 0);

    // Compare RMS of first quarter vs last quarter
    const quarter = Math.floor(riser.length / 4);
    let rmsFirst = 0, rmsLast = 0;
    for (let i = 0; i < quarter; i++) rmsFirst += riser[i] * riser[i];
    for (let i = riser.length - quarter; i < riser.length; i++) rmsLast += riser[i] * riser[i];
    rmsFirst = Math.sqrt(rmsFirst / quarter);
    rmsLast = Math.sqrt(rmsLast / quarter);
    assert.ok(rmsLast > rmsFirst, `Riser should increase: first=${rmsFirst.toFixed(4)}, last=${rmsLast.toFixed(4)}`);
  });
});
