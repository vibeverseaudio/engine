/**
 * Arrangement Dynamics Engine
 *
 * Transforms static, flat arrangements into living, breathing songs through:
 * - Energy curves: smooth per-bar intensity arcs instead of fixed section values
 * - Track activation: instruments enter/exit based on energy thresholds
 * - Drum variation: fills, ghost notes, open hats at section boundaries
 * - Transitions: drum fills, silence gaps, noise risers between sections
 * - Section variation: verse 2 ≠ verse 1, final chorus is bigger
 */

import { durationToSamples } from '../utils/music-theory.js';
import { SAMPLE_RATE, noise } from '../generator.js';

// ─── Energy Curve ────────────────────────────────────────────

/**
 * Target energy and curve shape for each section type.
 */
const SECTION_ENERGY = {
  intro:     { target: 0.25, shape: 'ramp-up' },
  verse:     { target: 0.5,  shape: 'ramp-up' },
  chorus:    { target: 0.85, shape: 'sustain' },
  bridge:    { target: 0.4,  shape: 'peak-mid' },
  buildup:   { target: 0.7,  shape: 'ramp-up' },
  drop:      { target: 1.0,  shape: 'instant' },
  breakdown: { target: 0.2,  shape: 'ramp-down' },
  outro:     { target: 0.15, shape: 'ramp-down' },
};

/**
 * Generate a smooth energy curve for every bar of the song.
 * Energy flows continuously — the end of one section feeds into the start of the next.
 *
 * @param {string[]} sections - Section name list (e.g. ['intro', 'verse', 'chorus', ...])
 * @param {function} getBars - Function(sectionName) → number of bars
 * @param {string} genre - Genre name (affects curve intensity)
 * @returns {{ bar: number, section: string, sectionIndex: number, energy: number, barInSection: number, totalBarsInSection: number, isTransitionBar: boolean }[]}
 */
export function generateEnergyCurve(sections, getBars, genre) {
  const curve = [];
  let currentEnergy = 0.05; // Start near silence
  let globalBar = 0;

  for (let si = 0; si < sections.length; si++) {
    const sectionName = sections[si];
    const bars = getBars(sectionName);
    const config = SECTION_ENERGY[sectionName] || { target: 0.5, shape: 'sustain' };
    const target = config.target;

    // EDM/trap/dnb get sharper energy contrasts
    const sharpGenres = ['edm', 'trap', 'dnb', 'house'];
    const sharpness = sharpGenres.includes(genre) ? 1.5 : 1.0;

    for (let bar = 0; bar < bars; bar++) {
      const progress = bars > 1 ? bar / (bars - 1) : 1;
      let energy;

      switch (config.shape) {
        case 'ramp-up':
          energy = currentEnergy + (target - currentEnergy) * easeInOut(progress);
          break;
        case 'ramp-down':
          // Ease-out: fast decay early, slow taper at end (concave curve)
          energy = currentEnergy + (target - currentEnergy) * (1 - Math.pow(1 - progress, 3));
          break;
        case 'sustain':
          // Quick rise to target, then hold
          energy = currentEnergy + (target - currentEnergy) * Math.min(1, progress * 3);
          break;
        case 'instant':
          // Jump to target on first bar
          energy = bar === 0 ? target : target * (1 - 0.05 * progress); // Slight decay
          break;
        case 'peak-mid': {
          // Rise to target at midpoint, then fall
          const midProgress = progress < 0.5 ? progress * 2 : 2 - progress * 2;
          energy = currentEnergy + (target - currentEnergy) * easeInOut(midProgress);
          break;
        }
        default:
          energy = target;
      }

      // Apply genre sharpness — higher exponent = sharper contrast
      // e.g. sharpness=1.5: 0.3^1.5 ≈ 0.16 (sharper drop-off for low energy)
      if (sharpness > 1) {
        energy = Math.pow(energy, sharpness);
      }

      const isTransitionBar = bar === bars - 1 && si < sections.length - 1;

      curve.push({
        bar: globalBar,
        section: sectionName,
        sectionIndex: si,
        energy: Math.max(0, Math.min(1, energy)),
        barInSection: bar,
        totalBarsInSection: bars,
        isTransitionBar,
      });

      globalBar++;
    }

    // Carry energy forward to next section
    if (curve.length > 0) {
      currentEnergy = curve[curve.length - 1].energy;
    }
  }

  return curve;
}

/** Smooth ease-in-out (cubic). */
function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ─── Track Activation ────────────────────────────────────────

/**
 * Energy thresholds at which each track enters/exits, per genre.
 * Lower threshold = track enters earlier (at lower energy).
 */
const ACTIVATION_MAPS = {
  pop:    { kick: 0.20, snare: 0.30, hihat: 0.15, clap: 0.50, bass: 0.25, chords: 0.10, pad: 0.08, melody: 0.45, arp: 0.55 },
  edm:    { kick: 0.30, snare: 0.35, hihat: 0.20, clap: 0.40, bass: 0.30, chords: 0.15, pad: 0.10, melody: 0.50, arp: 0.40 },
  hiphop: { kick: 0.15, snare: 0.20, hihat: 0.10, clap: 0.45, bass: 0.15, chords: 0.20, pad: 0.10, melody: 0.50, arp: 0.60 },
  trap:   { kick: 0.15, snare: 0.20, hihat: 0.10, clap: 0.45, bass: 0.15, chords: 0.20, pad: 0.10, melody: 0.50, arp: 0.55 },
  lofi:   { kick: 0.15, snare: 0.20, hihat: 0.10, clap: 0.60, bass: 0.15, chords: 0.08, pad: 0.05, melody: 0.40, arp: 0.55 },
  rock:   { kick: 0.20, snare: 0.25, hihat: 0.15, clap: 0.55, bass: 0.20, chords: 0.15, pad: 0.20, melody: 0.45, arp: 0.60 },
  house:  { kick: 0.15, snare: 0.40, hihat: 0.10, clap: 0.25, bass: 0.20, chords: 0.15, pad: 0.10, melody: 0.50, arp: 0.35 },
  dnb:    { kick: 0.20, snare: 0.25, hihat: 0.10, clap: 0.45, bass: 0.20, chords: 0.20, pad: 0.10, melody: 0.50, arp: 0.45 },
  jazz:   { kick: 0.10, snare: 0.15, hihat: 0.05, clap: 0.60, bass: 0.10, chords: 0.05, pad: 0.08, melody: 0.35, arp: 0.50 },
};

/**
 * Resolve per-bar track activation based on the energy curve.
 * Each track fades in/out around its energy threshold with a smooth gain ramp.
 *
 * @param {{ energy: number }[]} energyCurve - Per-bar energy data
 * @param {string} genre - Genre name
 * @returns {{ [trackName: string]: { active: boolean, gain: number } }[]} Per-bar activation
 */
export function resolveTrackActivation(energyCurve, genre) {
  const thresholds = ACTIVATION_MAPS[genre] || ACTIVATION_MAPS.pop;
  const fadeWidth = 0.1; // Energy range over which a track fades in/out

  return energyCurve.map(({ energy }) => {
    const tracks = {};
    for (const [track, threshold] of Object.entries(thresholds)) {
      if (energy >= threshold) {
        // Smooth fade-in over fadeWidth energy range above threshold
        const fadeProgress = Math.min(1, (energy - threshold) / fadeWidth);
        tracks[track] = { active: true, gain: fadeProgress };
      } else {
        // Below threshold — check if we're in the fade-out zone
        const distBelow = threshold - energy;
        if (distBelow < fadeWidth) {
          tracks[track] = { active: true, gain: 1 - distBelow / fadeWidth };
        } else {
          tracks[track] = { active: false, gain: 0 };
        }
      }
    }
    return tracks;
  });
}

// ─── Drum Pattern Variation ──────────────────────────────────

/**
 * Variate a drum pattern based on position in section and energy.
 * Adds fills at bar 4/8, big fill on last bar, ghost notes at high energy,
 * open hi-hats at energy > 0.6.
 *
 * @param {Object} basePattern - { kick: [...16], snare: [...16], hihat: [...16], ... }
 * @param {number} barInSection - Which bar of the section (0-indexed)
 * @param {number} totalBars - Total bars in this section
 * @param {number} energy - Current bar energy (0-1)
 * @param {string} element - Which drum element to variate
 * @returns {number[]} Modified 16-step pattern for this bar
 */
export function variateDrumPattern(basePattern, barInSection, totalBars, energy, element) {
  const pattern = [...(basePattern || [])];
  const isLastBar = barInSection === totalBars - 1;
  const isFillBar = (barInSection + 1) % 4 === 0; // Every 4th bar

  if (element === 'snare') {
    if (isLastBar) {
      // Big fill on last bar: snare roll in final 4 steps
      pattern[12] = 1;
      pattern[13] = 0.8;
      pattern[14] = 0.9;
      pattern[15] = 1;
    } else if (isFillBar) {
      // Small fill: extra hits in last 2 beats
      pattern[10] = pattern[10] || 0.5;
      pattern[13] = pattern[13] || 0.6;
      pattern[14] = pattern[14] || 0.7;
    }
  }

  if (element === 'kick') {
    if (isLastBar) {
      // Big fill: double-kick leading into next section
      pattern[14] = pattern[14] || 0.8;
      pattern[15] = pattern[15] || 0.9;
    }
    // At high energy, add extra kick hits
    if (energy > 0.8) {
      pattern[6] = pattern[6] || 0.5;
      pattern[10] = pattern[10] || 0.5;
    }
  }

  if (element === 'hihat') {
    // Open hi-hat feel at higher energy (every other hit louder)
    if (energy > 0.6) {
      for (let i = 0; i < 16; i += 4) {
        pattern[i + 2] = Math.max(pattern[i + 2] || 0, 0.7);
      }
    }
    // At very high energy, go to all 16th notes
    if (energy > 0.85) {
      for (let i = 0; i < 16; i++) {
        pattern[i] = pattern[i] || 0.4;
      }
    }
    // Diminish hi-hats on fill bars to let snare through
    if (isLastBar) {
      for (let i = 12; i < 16; i++) {
        pattern[i] = (pattern[i] || 0) * 0.3;
      }
    }
  }

  if (element === 'clap') {
    // Add clap on final bar for emphasis
    if (isLastBar) {
      pattern[12] = Math.max(pattern[12] || 0, 0.8);
    }
  }

  // Ghost notes at high energy (for any drum element)
  if (energy > 0.7 && !isLastBar) {
    for (let i = 0; i < 16; i++) {
      if (pattern[i] === 0 && Math.random() < 0.08 * energy) {
        pattern[i] = 0.2 + Math.random() * 0.15; // Quiet ghost
      }
    }
  }

  return pattern;
}

// ─── Transitions ─────────────────────────────────────────────

/**
 * Generate transition audio between sections.
 *
 * @param {string} fromSection - Current section name
 * @param {string} toSection - Next section name
 * @param {number} barDuration - Duration of one bar in seconds
 * @param {number} energy - Current energy level
 * @returns {{ type: string, audio: Float32Array|null, offsetBeats: number }} Transition data
 */
export function generateTransition(fromSection, toSection, barDuration, _energy) {
  const stepDuration = barDuration / 16;

  // Buildup → drop: 1-beat silence gap
  if (fromSection === 'buildup' && toSection === 'drop') {
    const silenceDuration = barDuration / 4; // 1 beat
    return {
      type: 'silence-gap',
      audio: null,
      silenceDuration,
      offsetBeats: -1, // Applied to the last beat of the previous section
    };
  }

  // Any section → chorus/drop: snare roll fill
  if (toSection === 'chorus' || toSection === 'drop') {
    const fillDuration = barDuration / 2; // Last 2 beats
    const fillSamples = durationToSamples(fillDuration);
    const audio = new Float32Array(fillSamples);

    // Snare roll with increasing density and volume
    const stepsInFill = 8; // 8 sixteenth notes
    const stepSamples = durationToSamples(stepDuration);

    for (let step = 0; step < stepsInFill; step++) {
      const progress = step / stepsInFill;
      const velocity = 0.3 + 0.7 * progress; // Crescendo
      const offset = step * stepSamples;

      // Generate a quick noise burst (snare-like)
      const hitDuration = Math.floor(SAMPLE_RATE * 0.04);
      for (let i = 0; i < hitDuration && offset + i < fillSamples; i++) {
        const env = Math.exp(-i / (SAMPLE_RATE * 0.015));
        audio[offset + i] += noise() * env * velocity * 0.4;
      }
    }

    return { type: 'snare-roll', audio, offsetBeats: -2 };
  }

  // Verse → bridge or breakdown: gentle fade
  if (toSection === 'bridge' || toSection === 'breakdown') {
    return { type: 'none', audio: null, offsetBeats: 0 };
  }

  return { type: 'none', audio: null, offsetBeats: 0 };
}

/**
 * Generate a noise riser (ascending filtered white noise) for buildup sections.
 * Creates the "whoosh" that builds tension before a drop.
 *
 * @param {number} duration - Duration in seconds
 * @param {number} gain - Output gain (0-1)
 * @returns {Float32Array}
 */
export function generateNoiseRiser(duration, gain = 0.3) {
  const numSamples = durationToSamples(duration);
  const audio = new Float32Array(numSamples);

  // Simple one-pole filter state
  let filterState = 0;

  for (let i = 0; i < numSamples; i++) {
    const progress = i / numSamples;

    // Amplitude: crescendo
    const amplitude = progress * progress * gain;

    // Filter cutoff: sweeps from 200Hz to 8000Hz
    const cutoff = 200 + 7800 * progress * progress;
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / SAMPLE_RATE;
    const alpha = dt / (rc + dt);

    const raw = noise();
    filterState += alpha * (raw - filterState);

    audio[i] = filterState * amplitude;
  }

  return audio;
}

// ─── Section Variation ───────────────────────────────────────

/**
 * Get variation parameters based on how many times a section has occurred.
 * Verse 2 is busier than verse 1, chorus 2 is wider, final chorus is biggest.
 *
 * @param {string} sectionName - Section type name
 * @param {number} occurrence - How many times this section has appeared (1-indexed)
 * @param {number} totalOccurrences - Total times this section appears in the song
 * @returns {{ addOpenHat: boolean, busierBass: boolean, addCounterMelody: boolean,
 *             widenStereo: boolean, octaveUpMelody: boolean, extraGain: number }}
 */
export function getSectionVariation(sectionName, occurrence, totalOccurrences) {
  const variation = {
    addOpenHat: false,
    busierBass: false,
    addCounterMelody: false,
    widenStereo: false,
    octaveUpMelody: false,
    extraGain: 0,
  };

  if (sectionName === 'verse') {
    if (occurrence >= 2) {
      variation.addOpenHat = true;
      variation.busierBass = true;
    }
    if (occurrence >= 3) {
      variation.addCounterMelody = true;
    }
  }

  if (sectionName === 'chorus') {
    if (occurrence >= 2) {
      variation.widenStereo = true;
      variation.extraGain = 0.05;
    }
    if (occurrence === totalOccurrences) {
      variation.octaveUpMelody = true;
      variation.extraGain = 0.1;
    }
  }

  if (sectionName === 'drop') {
    if (occurrence >= 2) {
      variation.widenStereo = true;
      variation.extraGain = 0.05;
    }
    if (occurrence === totalOccurrences) {
      variation.octaveUpMelody = true;
      variation.extraGain = 0.1;
    }
  }

  return variation;
}

// ─── Bass Pattern Variation ──────────────────────────────────

/**
 * Get a busier bass pattern for later verses and high-energy sections.
 * Returns beat-level pattern (4 values for 4 beats).
 *
 * @param {number} energy - Current energy (0-1)
 * @param {boolean} busier - Whether to use busier pattern
 * @returns {number[]} 4-element beat pattern
 */
export function getBassPattern(energy, busier) {
  if (busier || energy > 0.75) {
    return [1, 0.5, 0.7, 0.4]; // All 4 beats
  }
  if (energy > 0.5) {
    return [1, 0, 0.7, 0]; // Root + fifth
  }
  return [1, 0, 0.5, 0]; // Sparse
}

export { SECTION_ENERGY, ACTIVATION_MAPS };
