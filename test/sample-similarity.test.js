import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractFeatureVector, similarity, compatibility,
  findSimilar, findCompatible, computeCentroid
} from '../src/analysis/sample-similarity.js';

/** Create a mock catalog entry with realistic features. */
function mockEntry(overrides = {}) {
  return {
    id: overrides.id || 'sample-001',
    type: overrides.type || 'synth',
    key: overrides.key || 'C',
    bpm: overrides.bpm || 120,
    tags: overrides.tags || [],
    features: {
      rms: 0.3,
      peak: 0.8,
      crestFactor: 2.67,
      zeroCrossingRate: 0.05,
      spectralCentroid: 2000,
      spectralBandwidth: 1500,
      spectralRolloff: 5000,
      spectralFlatness: 0.3,
      mfccMean: [10, -5, 3, -2, 1, -1, 0.5, -0.3, 0.2, -0.1, 0.05, -0.02, 0.01],
      attackTime: 0.01,
      decayTime: 0.1,
      sustainLevel: 0.6,
      ...(overrides.features || {})
    }
  };
}

// ─── extractFeatureVector ───────────────────────────────────────────────────

describe('extractFeatureVector', () => {
  it('returns array with 26 elements', () => {
    const vec = extractFeatureVector(mockEntry());
    assert.ok(Array.isArray(vec), 'should return array');
    assert.equal(vec.length, 26);
  });

  it('returns null without features', () => {
    const entry = mockEntry();
    delete entry.features;
    assert.equal(extractFeatureVector(entry), null);
  });

  it('encodes key as circle-of-fifths projection', () => {
    const vecC = extractFeatureVector(mockEntry({ key: 'C' }));
    const vecG = extractFeatureVector(mockEntry({ key: 'G' }));
    const vecFs = extractFeatureVector(mockEntry({ key: 'F#' }));
    // Key is encoded in last 2 dimensions (sin/cos of position)
    // C and G are adjacent on circle of fifths → closer than C and F#
    assert.ok(vecC !== null && vecG !== null && vecFs !== null);
    // Different keys should produce different vectors at the key dimensions
    assert.ok(vecC[24] !== vecFs[24] || vecC[25] !== vecFs[25],
      'C and F# should have different key projections');
  });

  it('normalizes BPM into feature vector', () => {
    const vec80 = extractFeatureVector(mockEntry({ bpm: 80 }));
    const vec160 = extractFeatureVector(mockEntry({ bpm: 160 }));
    assert.ok(vec80 !== null && vec160 !== null);
    // BPM dimension (index 23) should differ
    assert.ok(vec80[23] !== vec160[23], 'different BPMs should produce different values');
  });
});

// ─── similarity ─────────────────────────────────────────────────────────────

describe('similarity', () => {
  it('returns 0 for identical entries', () => {
    const a = mockEntry();
    assert.equal(similarity(a, a), 0);
  });

  it('is symmetric', () => {
    const a = mockEntry({ key: 'C', bpm: 120 });
    const b = mockEntry({ key: 'G', bpm: 140, features: { spectralCentroid: 4000 } });
    const ab = similarity(a, b);
    const ba = similarity(b, a);
    assert.ok(Math.abs(ab - ba) < 1e-10, `similarity should be symmetric: ${ab} vs ${ba}`);
  });

  it('is low for similar entries', () => {
    const a = mockEntry({ key: 'C', bpm: 120 });
    const b = mockEntry({ key: 'C', bpm: 122, features: { spectralCentroid: 2100 } });
    const score = similarity(a, b);
    assert.ok(score < 0.3, `similar entries should score low: ${score}`);
  });

  it('is high for dissimilar entries', () => {
    const a = mockEntry({ key: 'C', bpm: 80, features: {
      rms: 0.1, spectralCentroid: 500, mfccMean: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }});
    const b = mockEntry({ key: 'F#', bpm: 160, features: {
      rms: 0.9, spectralCentroid: 8000, mfccMean: [20, -10, 8, -6, 4, -3, 2, -1, 0.8, -0.5, 0.3, -0.2, 0.1]
    }});
    const score = similarity(a, b);
    assert.ok(score > 0.3, `dissimilar entries should score high: ${score}`);
  });

  it('returns 1 without features', () => {
    const a = { id: 'a', type: 'kick' };
    const b = { id: 'b', type: 'snare' };
    assert.equal(similarity(a, b), 1);
  });
});

// ─── compatibility ──────────────────────────────────────────────────────────

describe('compatibility', () => {
  it('returns 0.5 baseline without features', () => {
    const a = { id: 'a', type: 'kick' };
    const b = { id: 'b', type: 'snare' };
    const score = compatibility(a, b);
    assert.ok(Math.abs(score - 0.5) < 0.01, `should be ~0.5 baseline, got ${score}`);
  });

  it('rewards compatible keys (C and G)', () => {
    const base = mockEntry({ key: 'C' });
    const compatible = mockEntry({ key: 'G', id: 'g' });
    const distant = mockEntry({ key: 'F#', id: 'fs' });
    const scoreComp = compatibility(base, compatible);
    const scoreDist = compatibility(base, distant);
    assert.ok(scoreComp > scoreDist,
      `compatible key score ${scoreComp} should beat distant ${scoreDist}`);
  });

  it('rewards complementary spectra (different types)', () => {
    // Complementary check only applies when types differ (different roles in a mix)
    const low = mockEntry({ id: 'low', type: 'bass', features: { spectralRolloff: 300, attackTime: 0.01 } });
    const high = mockEntry({ id: 'high', type: 'synth', features: { spectralRolloff: 12000, attackTime: 0.5 } });
    const same = mockEntry({ id: 'same', type: 'synth', features: { spectralRolloff: 300, attackTime: 0.01 } });
    const compScore = compatibility(low, high);
    const sameScore = compatibility(low, same);
    assert.ok(compScore > sameScore,
      `complementary spectra ${compScore} should score higher than overlapping ${sameScore}`);
  });

  it('result is in [0,1]', () => {
    const a = mockEntry({ key: 'C', bpm: 120 });
    const b = mockEntry({ key: 'E', bpm: 90, id: 'b', features: { spectralCentroid: 5000 } });
    const score = compatibility(a, b);
    assert.ok(score >= 0 && score <= 1, `score ${score} should be in [0,1]`);
  });
});

// ─── findSimilar ────────────────────────────────────────────────────────────

describe('findSimilar', () => {
  const ref = mockEntry({ id: 'ref', key: 'C', bpm: 120 });
  const candidates = [
    ref,
    mockEntry({ id: 'near', key: 'C', bpm: 122, features: { spectralCentroid: 2100 } }),
    mockEntry({ id: 'far', key: 'F#', bpm: 160, features: { spectralCentroid: 8000, rms: 0.9 } }),
    mockEntry({ id: 'mid', key: 'D', bpm: 130, features: { spectralCentroid: 3000 } }),
  ];

  it('returns results sorted ascending by score', () => {
    const results = findSimilar(ref, candidates);
    for (let i = 1; i < results.length; i++) {
      assert.ok(results[i].score >= results[i - 1].score,
        `results should be ascending: ${results[i - 1].score} <= ${results[i].score}`);
    }
  });

  it('excludes the reference sample', () => {
    const results = findSimilar(ref, candidates);
    const ids = results.map(r => r.sample.id);
    assert.ok(!ids.includes('ref'), 'should not include reference');
  });

  it('respects n parameter', () => {
    const results = findSimilar(ref, candidates, { n: 2 });
    assert.equal(results.length, 2);
  });
});

// ─── findCompatible ─────────────────────────────────────────────────────────

describe('findCompatible', () => {
  const ref = mockEntry({ id: 'ref', key: 'C', bpm: 120 });
  const candidates = [
    ref,
    mockEntry({ id: 'a', key: 'G', bpm: 120 }),
    mockEntry({ id: 'b', key: 'F#', bpm: 160, features: { spectralCentroid: 8000 } }),
    mockEntry({ id: 'c', key: 'D', bpm: 120 }),
  ];

  it('returns results sorted descending by score', () => {
    const results = findCompatible(ref, candidates);
    for (let i = 1; i < results.length; i++) {
      assert.ok(results[i].score <= results[i - 1].score,
        `results should be descending: ${results[i - 1].score} >= ${results[i].score}`);
    }
  });

  it('excludes the reference sample', () => {
    const results = findCompatible(ref, candidates);
    const ids = results.map(r => r.sample.id);
    assert.ok(!ids.includes('ref'), 'should not include reference');
  });

  it('respects n parameter', () => {
    const results = findCompatible(ref, candidates, { n: 1 });
    assert.equal(results.length, 1);
  });
});

// ─── computeCentroid ────────────────────────────────────────────────────────

describe('computeCentroid', () => {
  it('computes elementwise average', () => {
    const a = mockEntry({ id: 'a', bpm: 120 });
    const b = mockEntry({ id: 'b', bpm: 120 });
    const centroid = computeCentroid([a, b]);
    assert.ok(centroid !== null, 'should not be null');
    assert.equal(centroid.length, 26);
    // Both have identical features → centroid should equal either vector
    const vec = extractFeatureVector(a);
    for (let i = 0; i < centroid.length; i++) {
      assert.ok(Math.abs(centroid[i] - vec[i]) < 1e-6,
        `centroid[${i}] should match: ${centroid[i]} vs ${vec[i]}`);
    }
  });

  it('returns null for empty array', () => {
    assert.equal(computeCentroid([]), null);
  });

  it('skips entries without features', () => {
    const valid = mockEntry({ id: 'a' });
    const noFeatures = { id: 'b', type: 'kick' };
    const centroid = computeCentroid([valid, noFeatures]);
    assert.ok(centroid !== null, 'should compute from valid entries');
    assert.equal(centroid.length, 26);
  });
});
