/**
 * Genre-aware per-track effect presets.
 *
 * Each genre maps tracks to insert-effect params.
 * Insert effects use `{ enabled: true, ...params }`.
 * Omitted tracks/effects fall through to mixer defaults.
 *
 * Reverb/delay send levels are set in mixer.js TRACK_SENDS.
 * Per-track overrides can be added here via reverb/delay sendLevel keys.
 */

export const GENRE_TRACK_PRESETS = {
  lofi: {
    kick:   { eq: { lowGain: 2, midGain: -1, highGain: -3 } },
    snare:  { saturation: { enabled: true, drive: 2, mix: 0.3 } },
    hihat:  { bitcrusher: { enabled: true, bits: 10, rateReduction: 2 }, eq: { lowGain: -4, midGain: 0, highGain: -2 } },
    bass:   { saturation: { enabled: true, drive: 1.5, mix: 0.2 } },
    chords: { saturation: { enabled: true, drive: 1.5, mix: 0.2 }, chorus: { enabled: true, rate: 0.6, depth: 2, mix: 0.2 } },
    melody: { bitcrusher: { enabled: true, bits: 12, rateReduction: 1 } },
    counterMelody: { bitcrusher: { enabled: true, bits: 12, rateReduction: 1 } },
    pad:    { saturation: { enabled: true, drive: 1.0, mix: 0.15 }, chorus: { enabled: true, rate: 0.5, depth: 2.5, mix: 0.2 } },
    arp:    { chorus: { enabled: true, rate: 0.8, depth: 2, mix: 0.3 } },
  },

  edm: {
    kick:   { compressor: { enabled: true, threshold: -8, ratio: 4, attack: 5, release: 80, makeupGain: 3 }, eq: { lowGain: 3, midGain: 0, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 8, release: 60, makeupGain: 3 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 3 } },
    bass:   { compressor: { enabled: true, threshold: -10, ratio: 6, attack: 3, release: 50, makeupGain: 4 }, sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    melody: { saturation: { enabled: true, drive: 1.8, mix: 0.25 } },
    counterMelody: { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    pad:    { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    arp:    { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
  },

  hiphop: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 3, attack: 10, release: 100, makeupGain: 2 }, eq: { lowGain: 4, midGain: -1, highGain: -2 } },
    snare:  { compressor: { enabled: true, threshold: -8, ratio: 3, attack: 8, release: 80, makeupGain: 2.5 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 1 } },
    bass:   { saturation: { enabled: true, drive: 1.5, mix: 0.25 }, eq: { lowGain: 3, midGain: 0, highGain: -4 } },
    chords: { saturation: { enabled: true, drive: 1.2, mix: 0.15 } },
    melody: { saturation: { enabled: true, drive: 0.8, mix: 0.1 } },
    counterMelody: { saturation: { enabled: true, drive: 1.0, mix: 0.1 } },
    pad:    { eq: { lowGain: -2, midGain: 0, highGain: -1 } },
    arp:    { bitcrusher: { enabled: true, bits: 14, rateReduction: 1 } },
  },

  pop: {
    kick:   { eq: { lowGain: 2, midGain: 0, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 2.5, attack: 8, release: 60, makeupGain: 2 } },
    hihat:  { eq: { lowGain: -2, midGain: 0, highGain: 2 } },
    bass:   { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 10, release: 80, makeupGain: 3 } },
    chords: { chorus: { enabled: true, rate: 0.8, depth: 1.5, mix: 0.18 } },
    melody: { chorus: { enabled: true, rate: 1.0, depth: 1, mix: 0.15 } },
    counterMelody: { chorus: { enabled: true, rate: 0.6, depth: 1.5, mix: 0.2 } },
    pad:    { chorus: { enabled: true, rate: 0.8, depth: 2, mix: 0.2 } },
    arp:    { chorus: { enabled: true, rate: 1.2, depth: 1.5, mix: 0.25 } },
  },

  trap: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 4, attack: 5, release: 60, makeupGain: 2 }, eq: { lowGain: 4, midGain: -2, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 3, makeupGain: 3 } },
    hihat:  { eq: { lowGain: -4, midGain: 0, highGain: 3 } },
    bass:   { saturation: { enabled: true, drive: 2, mix: 0.3 }, sidechain: { enabled: true, amount: 0.6, threshold: 0.08 } },
    chords: { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    melody: { saturation: { enabled: true, drive: 2.0, mix: 0.3 } },
    counterMelody: { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    pad:    { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    arp:    { bitcrusher: { enabled: true, bits: 12, rateReduction: 1 } },
  },

  rock: {
    kick:   { compressor: { enabled: true, threshold: -8, ratio: 3, attack: 10, release: 80, makeupGain: 2.5 }, eq: { lowGain: 2, midGain: 1, highGain: 0 } },
    snare:  { compressor: { enabled: true, threshold: -10, ratio: 3, attack: 5, release: 60, makeupGain: 3 } },
    hihat:  { eq: { lowGain: -2, midGain: 0, highGain: 2 } },
    bass:   { saturation: { enabled: true, drive: 2, mix: 0.3 }, compressor: { enabled: true, threshold: -10, ratio: 4, makeupGain: 3.5 } },
    chords: { saturation: { enabled: true, drive: 1.5, mix: 0.2 } },
    melody: { saturation: { enabled: true, drive: 1.5, mix: 0.2 } },
    counterMelody: { saturation: { enabled: true, drive: 1, mix: 0.15 } },
    pad:    { saturation: { enabled: true, drive: 1.2, mix: 0.15 } },
    arp:    { saturation: { enabled: true, drive: 1.0, mix: 0.12 } },
  },

  house: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 4, attack: 5, release: 60, makeupGain: 2 }, eq: { lowGain: 3, midGain: 0, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -8, ratio: 3, attack: 5, release: 50, makeupGain: 2 } },
    hihat:  { eq: { lowGain: -3, midGain: 0, highGain: 2 } },
    bass:   { sidechain: { enabled: true, amount: 0.55, threshold: 0.1 }, compressor: { enabled: true, threshold: -8, ratio: 4, makeupGain: 3 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    melody: { sidechain: { enabled: true, amount: 0.3, threshold: 0.1 } },
    counterMelody: { sidechain: { enabled: true, amount: 0.35, threshold: 0.1 } },
    pad:    { sidechain: { enabled: true, amount: 0.35, threshold: 0.1 } },
    arp:    { sidechain: { enabled: true, amount: 0.3, threshold: 0.1 }, chorus: { enabled: true, rate: 1.0, depth: 2, mix: 0.3 } },
  },

  dnb: {
    kick:   { compressor: { enabled: true, threshold: -6, ratio: 5, attack: 3, release: 50, makeupGain: 2.5 }, eq: { lowGain: 3, midGain: 1, highGain: -1 } },
    snare:  { compressor: { enabled: true, threshold: -8, ratio: 4, attack: 3, release: 50, makeupGain: 3 } },
    hihat:  { eq: { lowGain: -4, midGain: 0, highGain: 3 } },
    bass:   { saturation: { enabled: true, drive: 2, mix: 0.35 }, sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    chords: { sidechain: { enabled: true, amount: 0.5, threshold: 0.1 } },
    melody: { saturation: { enabled: true, drive: 1.5, mix: 0.2 } },
    counterMelody: { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    pad:    { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
    arp:    { sidechain: { enabled: true, amount: 0.4, threshold: 0.1 } },
  },

  jazz: {
    kick:   { eq: { lowGain: 1, midGain: 1, highGain: 0 } },
    snare:  { eq: { lowGain: 0, midGain: 1, highGain: 1 }, compressor: { enabled: true, threshold: -12, ratio: 2, attack: 10, release: 80, makeupGain: 1.5 } },
    hihat:  { eq: { lowGain: -2, midGain: 0, highGain: 1 } },
    bass:   { eq: { lowGain: 2, midGain: 1, highGain: -2 }, compressor: { enabled: true, threshold: -12, ratio: 2, attack: 12, release: 100, makeupGain: 1.5 } },
    chords: { chorus: { enabled: true, rate: 0.4, depth: 1.5, mix: 0.15 } },
    melody: { chorus: { enabled: true, rate: 0.3, depth: 1, mix: 0.12 } },
    counterMelody: { chorus: { enabled: true, rate: 0.5, depth: 1.5, mix: 0.18 } },
    pad:    { chorus: { enabled: true, rate: 0.6, depth: 2, mix: 0.2 } },
    arp:    { chorus: { enabled: true, rate: 0.4, depth: 1, mix: 0.15 } },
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
