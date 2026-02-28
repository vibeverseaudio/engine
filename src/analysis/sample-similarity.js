/**
 * Sample Similarity — feature vectors, similarity scoring, and compatibility scoring.
 * Used for finding similar samples, building kits, and drift-based exploration.
 * Pure JavaScript, zero dependencies.
 */

// Circle of fifths positions for key projection
const KEY_POSITIONS = {
  'C': 0, 'G': 1, 'D': 2, 'A': 3, 'E': 4, 'B': 5,
  'F#': 6, 'Gb': 6, 'C#': 7, 'Db': 7, 'G#': 8, 'Ab': 8,
  'D#': 9, 'Eb': 9, 'A#': 10, 'Bb': 10, 'F': 11,
};

/**
 * Extract a normalized feature vector (~25 dimensions) from a catalog entry.
 * @param {Object} entry - Catalog entry with `features` object
 * @returns {number[]|null} Normalized feature vector, or null if no features
 */
export function extractFeatureVector(entry) {
  const f = entry.features;
  if (!f) return null;

  const vector = [];

  // MFCCs (13 coefficients) — raw values, normalized later
  if (f.mfccMean && f.mfccMean.length >= 13) {
    for (let i = 0; i < 13; i++) vector.push(f.mfccMean[i]);
  } else {
    for (let i = 0; i < 13; i++) vector.push(0);
  }

  // Spectral features (log-normalized to 0-1 range)
  vector.push(logNorm(f.spectralCentroid || 0, 50, 15000));   // [13]
  vector.push(logNorm(f.spectralRolloff || 0, 50, 15000));    // [14]
  vector.push(f.spectralFlatness || 0);                        // [15] already 0-1
  vector.push(logNorm(f.spectralBandwidth || 0, 10, 10000));   // [16]

  // Amplitude features
  vector.push(Math.min(1, (f.crestFactor || 0) / 20));        // [17]
  vector.push(Math.min(1, (f.rms || 0) * 3));                 // [18]
  vector.push(logNorm(f.zeroCrossingRate || 0, 10, 20000));    // [19]

  // Envelope descriptors (log-normalized 1ms-5s)
  vector.push(logNorm(f.attackTime || 0.001, 0.001, 5));      // [20]
  vector.push(logNorm(f.decayTime || 0.001, 0.001, 5));       // [21]
  vector.push(f.sustainLevel || 0);                            // [22] already 0-1

  // BPM (linear normalize 60-200)
  const bpm = entry.bpm || 0;
  vector.push(bpm > 0 ? Math.min(1, Math.max(0, (bpm - 60) / 140)) : 0.5); // [23]

  // Key as circle of fifths position (projected to unit circle x,y)
  const keyPos = entry.key ? (KEY_POSITIONS[entry.key] ?? -1) : -1;
  if (keyPos >= 0) {
    const angle = (keyPos / 12) * 2 * Math.PI;
    vector.push(0.5 + 0.5 * Math.cos(angle)); // [24]
    vector.push(0.5 + 0.5 * Math.sin(angle)); // [25]
  } else {
    vector.push(0.5); // [24]
    vector.push(0.5); // [25]
  }

  return vector;
}

/**
 * Weighted distance for similarity scoring.
 * Weight distribution: MFCCs (0.4), spectral shape (0.25), envelope (0.15), key/bpm (0.2)
 */
const SIMILARITY_WEIGHTS = [
  // MFCCs (13): weight 0.4 each / 13
  ...new Array(13).fill(0.4 / 13),
  // Spectral shape (4): centroid, rolloff, flatness, bandwidth — weight 0.25 each / 4
  ...new Array(4).fill(0.25 / 4),
  // Amplitude (3): crest, rms, zcr
  ...new Array(3).fill(0.05 / 3),
  // Envelope (3): attack, decay, sustain — weight 0.15 each / 3
  ...new Array(3).fill(0.15 / 3),
  // BPM (1) + Key (2): weight 0.2 / 3
  ...new Array(3).fill(0.2 / 3),
];

/**
 * Similarity score between two samples — "find samples like this one".
 * Lower = more similar. Range: 0 (identical) to ~1 (very different).
 * @param {Object} a - Catalog entry
 * @param {Object} b - Catalog entry
 * @returns {number}
 */
export function similarity(a, b) {
  const va = extractFeatureVector(a);
  const vb = extractFeatureVector(b);
  if (!va || !vb) return 1;

  // Weighted distance
  let sum = 0;
  for (let i = 0; i < va.length; i++) {
    const diff = va[i] - vb[i];
    sum += SIMILARITY_WEIGHTS[i] * diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Compatibility score — "do these sound good together in a mix?"
 * Higher = more compatible. Range: 0 (bad) to 1 (great).
 * @param {Object} a - Catalog entry
 * @param {Object} b - Catalog entry
 * @returns {number}
 */
export function compatibility(a, b) {
  const va = extractFeatureVector(a);
  const vb = extractFeatureVector(b);
  if (!va || !vb) return 0.5;

  let score = 0.5; // Baseline

  // Reward: similar MFCC neighborhood (same production aesthetic)
  let mfccDist = 0;
  for (let i = 0; i < 13; i++) {
    const diff = va[i] - vb[i];
    mfccDist += diff * diff;
  }
  mfccDist = Math.sqrt(mfccDist / 13);
  score += (1 - Math.min(1, mfccDist)) * 0.2; // Reward closeness

  // Reward: complementary spectral rolloff (different frequency ranges)
  const rolloffDiff = Math.abs(va[14] - vb[14]);
  const sameRole = a.type === b.type;
  if (sameRole) {
    // Same role: penalize identical spectral range (masking)
    score -= rolloffDiff < 0.1 ? 0.1 : 0;
  } else {
    // Different roles: reward complementary spectra
    score += rolloffDiff * 0.15;
  }

  // Reward: compatible key (circle of fifths proximity)
  const keyDistX = Math.abs(va[24] - vb[24]);
  const keyDistY = Math.abs(va[25] - vb[25]);
  const keyDist = Math.sqrt(keyDistX * keyDistX + keyDistY * keyDistY);
  score += (1 - Math.min(1, keyDist * 2)) * 0.15;

  // Reward: compatible BPM (within ±10 BPM)
  const bpmDiff = Math.abs(va[23] - vb[23]);
  score += (1 - Math.min(1, bpmDiff * 5)) * 0.1;

  // Reward: complementary envelopes for different roles
  if (!sameRole) {
    const attackDiff = Math.abs(va[20] - vb[20]);
    score += attackDiff * 0.1; // Reward different attack shapes
  }

  return Math.max(0, Math.min(1, score));
}

/**
 * Find the N most similar samples to a given sample.
 * @param {Object} sample - Reference catalog entry
 * @param {Object[]} candidates - Pool of catalog entries to search
 * @param {Object} [opts]
 * @param {number} [opts.n=10]
 * @returns {Array<{sample: Object, score: number}>}
 */
export function findSimilar(sample, candidates, opts = {}) {
  const n = opts.n || 10;
  const scored = candidates
    .filter(c => c.id !== sample.id)
    .map(c => ({ sample: c, score: similarity(sample, c) }))
    .sort((a, b) => a.score - b.score);
  return scored.slice(0, n);
}

/**
 * Find the N most compatible samples with a given sample.
 * @param {Object} sample - Reference catalog entry
 * @param {Object[]} candidates - Pool of catalog entries to search
 * @param {Object} [opts]
 * @param {number} [opts.n=10]
 * @returns {Array<{sample: Object, score: number}>}
 */
export function findCompatible(sample, candidates, opts = {}) {
  const n = opts.n || 10;
  const scored = candidates
    .filter(c => c.id !== sample.id)
    .map(c => ({ sample: c, score: compatibility(sample, c) }))
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, n);
}

/**
 * Compute the centroid (average feature vector) of a set of entries.
 * @param {Object[]} entries - Catalog entries
 * @returns {number[]|null}
 */
export function computeCentroid(entries) {
  const vectors = entries.map(e => extractFeatureVector(e)).filter(Boolean);
  if (vectors.length === 0) return null;

  const dim = vectors[0].length;
  const centroid = new Array(dim).fill(0);
  for (const v of vectors) {
    for (let i = 0; i < dim; i++) centroid[i] += v[i];
  }
  for (let i = 0; i < dim; i++) centroid[i] /= vectors.length;
  return centroid;
}

// ─── Helpers ──────────────────────────────────────────────────

function logNorm(value, min, max) {
  if (value <= min) return 0;
  if (value >= max) return 1;
  return Math.log(value / min) / Math.log(max / min);
}
