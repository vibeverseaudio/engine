/**
 * Genre-aware per-track effect presets.
 *
 * Each genre maps tracks to insert-effect params and send-level overrides.
 * Insert effects use `{ enabled: true, ...params }`.
 * Send overrides use `{ sendLevel: N }` or `{ enabled: false }`.
 * Omitted tracks/effects fall through to mixer defaults.
 */

export const GENRE_TRACK_PRESETS = {
  lofi: {
    kick:   { eq: { lowGain: 2, midGain: -1, highGain: -3 } },
    snare:  { saturation: { enabled: true, drive: 2, mix: 0.3 }, reverb: { sendLevel: 0.25 } },
    hihat:  { bitcrusher: { enabled: true, bits: 10, rateReduction: 2 }, eq: { lowGain: -4, midGain: 0, highGain: -2 } },
    bass:   { saturation: { enabled: true, drive: 1.5, mix: 0.2 } },
    chords: { chorus: { enabled: true, rate: 0.8, depth: 4, mix: 0.3, feedback: 0.15 }, reverb: { sendLevel: 0.35 } },
    melody: { bitcrusher: { enabled: true, bits: 12, rateReduction: 1 }, chorus: { enabled: true, rate: 1.0, depth: 3, mix: 0.25 } },
    pad:    { reverb: { sendLevel: 0.5 }, delay: { sendLevel: 0.15 } },
    arp:    { chorus: { enabled: true, rate: 1.2, depth: 3, mix: 0.3 }, delay: { sendLevel: 0.25 } },
  },

  edm: {
    kick:   { compressor: { enabled: true, threshold: -8, ratio: 4, attack: 5, release: 80 }, eq: { lowGain: 3, midGain: 0, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 8, release: 60 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 3 } },
    bass:   { compressor: { enabled: true, threshold: -10, ratio: 6, attack: 3, release: 50 }, sidechain: { enabled: true, amount: 0.7, threshold: 0.08 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 }, reverb: { sendLevel: 0.2 } },
    melody: { delay: { sendLevel: 0.25 }, reverb: { sendLevel: 0.15 } },
    pad:    { sidechain: { enabled: true, amount: 0.6, threshold: 0.1 }, reverb: { sendLevel: 0.45 } },
    arp:    { delay: { sendLevel: 0.35 }, sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
  },

  hiphop: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 3, attack: 10, release: 100 }, eq: { lowGain: 4, midGain: -1, highGain: -2 } },
    snare:  { compressor: { enabled: true, threshold: -8, ratio: 3, attack: 8, release: 80 }, reverb: { sendLevel: 0.15 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 1 } },
    bass:   { saturation: { enabled: true, drive: 2, mix: 0.3 }, eq: { lowGain: 3, midGain: 0, highGain: -4 } },
    chords: { reverb: { sendLevel: 0.2 }, delay: { sendLevel: 0.1 } },
    melody: { delay: { sendLevel: 0.15 }, reverb: { sendLevel: 0.2 } },
    pad:    { reverb: { sendLevel: 0.35 } },
    arp:    { delay: { sendLevel: 0.2 } },
  },

  pop: {
    kick:   { eq: { lowGain: 2, midGain: 0, highGain: -1 } },
    snare:  { reverb: { sendLevel: 0.25 } },
    hihat:  { eq: { lowGain: -2, midGain: 0, highGain: 2 } },
    bass:   { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 10, release: 80 } },
    chords: { chorus: { enabled: true, rate: 1.2, depth: 2, mix: 0.2 }, reverb: { sendLevel: 0.3 } },
    melody: { reverb: { sendLevel: 0.3 }, delay: { sendLevel: 0.2 } },
    pad:    { reverb: { sendLevel: 0.4 } },
    arp:    { delay: { sendLevel: 0.25 }, reverb: { sendLevel: 0.2 } },
  },

  trap: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 4, attack: 5, release: 60 }, eq: { lowGain: 4, midGain: -2, highGain: -1 } },
    snare:  { reverb: { sendLevel: 0.15 }, compressor: { enabled: true, threshold: -10, ratio: 3 } },
    hihat:  { eq: { lowGain: -4, midGain: 0, highGain: 3 }, delay: { sendLevel: 0.1 } },
    bass:   { saturation: { enabled: true, drive: 2.5, mix: 0.4 }, sidechain: { enabled: true, amount: 0.6, threshold: 0.08 } },
    chords: { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 }, reverb: { sendLevel: 0.2 } },
    melody: { delay: { sendLevel: 0.2 }, reverb: { sendLevel: 0.15 } },
    pad:    { reverb: { sendLevel: 0.3 }, sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    arp:    { delay: { sendLevel: 0.3 }, bitcrusher: { enabled: true, bits: 12, rateReduction: 1 } },
  },

  rock: {
    kick:   { compressor: { enabled: true, threshold: -8, ratio: 3, attack: 10, release: 80 }, eq: { lowGain: 2, midGain: 1, highGain: 0 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 5, release: 60 }, reverb: { sendLevel: 0.3 } },
    hihat:  { eq: { lowGain: -2, midGain: 0, highGain: 2 } },
    bass:   { saturation: { enabled: true, drive: 3, mix: 0.4 }, compressor: { enabled: true, threshold: -10, ratio: 4 } },
    chords: { saturation: { enabled: true, drive: 2, mix: 0.3 }, reverb: { sendLevel: 0.25 } },
    melody: { saturation: { enabled: true, drive: 1.5, mix: 0.2 }, delay: { sendLevel: 0.2 } },
    pad:    { reverb: { sendLevel: 0.35 } },
    arp:    { delay: { sendLevel: 0.25 } },
  },

  house: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 4, attack: 5, release: 60 }, eq: { lowGain: 3, midGain: 0, highGain: -1 } },
    snare:  { reverb: { sendLevel: 0.2 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 2 } },
    bass:   { sidechain: { enabled: true, amount: 0.7, threshold: 0.08 }, compressor: { enabled: true, threshold: -8, ratio: 4 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 }, chorus: { enabled: true, rate: 1.0, depth: 2, mix: 0.2 } },
    melody: { delay: { sendLevel: 0.3 }, reverb: { sendLevel: 0.2 } },
    pad:    { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 }, reverb: { sendLevel: 0.4 } },
    arp:    { delay: { sendLevel: 0.35 }, sidechain: { enabled: true, amount: 0.3, threshold: 0.1 } },
  },

  dnb: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 5, attack: 3, release: 50 }, eq: { lowGain: 3, midGain: 1, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -8, ratio: 4, attack: 3, release: 50 }, reverb: { sendLevel: 0.2 } },
    hihat:  { eq: { lowGain: -4, midGain: 0, highGain: 3 } },
    bass:   { saturation: { enabled: true, drive: 3, mix: 0.5 }, sidechain: { enabled: true, amount: 0.8, threshold: 0.06 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 }, reverb: { sendLevel: 0.2 } },
    melody: { delay: { sendLevel: 0.2 }, reverb: { sendLevel: 0.15 } },
    pad:    { sidechain: { enabled: true, amount: 0.6, threshold: 0.1 }, reverb: { sendLevel: 0.35 } },
    arp:    { delay: { sendLevel: 0.3 }, sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
  },

  jazz: {
    kick:   { eq: { lowGain: 1, midGain: 1, highGain: 0 } },
    snare:  { reverb: { sendLevel: 0.3 }, eq: { lowGain: 0, midGain: 1, highGain: 1 } },
    hihat:  { reverb: { sendLevel: 0.15 }, eq: { lowGain: -2, midGain: 0, highGain: 1 } },
    bass:   { eq: { lowGain: 2, midGain: 1, highGain: -2 } },
    chords: { chorus: { enabled: true, rate: 0.6, depth: 2, mix: 0.2 }, reverb: { sendLevel: 0.35 }, delay: { sendLevel: 0.15 } },
    melody: { reverb: { sendLevel: 0.3 }, delay: { sendLevel: 0.2 } },
    pad:    { reverb: { sendLevel: 0.45 }, chorus: { enabled: true, rate: 0.5, depth: 2, mix: 0.15 } },
    arp:    { reverb: { sendLevel: 0.25 }, delay: { sendLevel: 0.2 } },
  },
};

export const PRESET_GENRES = Object.keys(GENRE_TRACK_PRESETS);

/**
 * Merge genre preset with user overrides.
 * User overrides win per-track (entire track object replaces preset).
 * Unknown genres fall through to empty preset (mixer defaults only).
 *
 * @param {string} genre - Genre name
 * @param {Object} userOverrides - { trackName: { effect: params } }
 * @returns {Object} Merged per-track effects map
 */
export function resolveTrackEffects(genre, userOverrides = {}) {
  const preset = GENRE_TRACK_PRESETS[genre] || {};
  const merged = {};

  // Start with preset tracks
  for (const [track, effects] of Object.entries(preset)) {
    merged[track] = { ...effects };
  }

  // User overrides win per-track
  for (const [track, effects] of Object.entries(userOverrides)) {
    if (!merged[track]) {
      merged[track] = { ...effects };
    } else {
      // Merge effect-by-effect within track, user wins per effect
      for (const [fx, params] of Object.entries(effects)) {
        merged[track][fx] = params;
      }
    }
  }

  return merged;
}
