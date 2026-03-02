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
import { SAMPLE_RATE, noise, generateTom } from '../generator.js';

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
 * Select the appropriate fill type based on genre and transition context.
 */
function selectFillType(fromSection, toSection, genre) {
  if (fromSection === 'buildup' && toSection === 'drop') return 'silence-gap';
  if (toSection !== 'chorus' && toSection !== 'drop') return 'none';

  const genreFills = {
    edm:    ['kick-buildup', 'snare-roll'],
    house:  ['kick-buildup', 'snare-roll'],
    dnb:    ['kick-buildup', 'tom-cascade'],
    rock:   ['tom-cascade', 'snare-roll'],
    pop:    ['snare-roll', 'tom-cascade'],
    hiphop: ['snare-roll'],
    trap:   ['snare-roll'],
    lofi:   ['simple-fill'],
    jazz:   ['simple-fill'],
  };

  const options = genreFills[genre] || ['snare-roll'];
  return options[Math.floor(Math.random() * options.length)];
}

/**
 * Generate transition audio between sections.
 *
 * @param {string} fromSection - Current section name
 * @param {string} toSection - Next section name
 * @param {number} barDuration - Duration of one bar in seconds
 * @param {number} energy - Current energy level
 * @param {string} genre - Genre name for fill type selection
 * @returns {{ type: string, audio: Float32Array|null, offsetBeats: number }} Transition data
 */
export function generateTransition(fromSection, toSection, barDuration, _energy, genre = 'pop') {
  const stepDuration = barDuration / 16;
  const fillType = selectFillType(fromSection, toSection, genre);

  // Buildup → drop: 1-beat silence gap
  if (fillType === 'silence-gap') {
    const silenceDuration = barDuration / 4; // 1 beat
    return {
      type: 'silence-gap',
      audio: null,
      silenceDuration,
      offsetBeats: -1,
    };
  }

  if (fillType === 'none') {
    return { type: 'none', audio: null, offsetBeats: 0 };
  }

  const fillDuration = barDuration / 2; // Last 2 beats
  const fillSamples = durationToSamples(fillDuration);
  const audio = new Float32Array(fillSamples);
  const stepSamples = durationToSamples(stepDuration);

  if (fillType === 'snare-roll') {
    // Snare roll with tonal component and crescendo
    const stepsInFill = 8;
    for (let step = 0; step < stepsInFill; step++) {
      const progress = step / stepsInFill;
      const velocity = 0.3 + 0.7 * progress;
      const offset = step * stepSamples;
      const hitDuration = Math.floor(SAMPLE_RATE * 0.04);
      for (let i = 0; i < hitDuration && offset + i < fillSamples; i++) {
        const env = Math.exp(-i / (SAMPLE_RATE * 0.015));
        // Noise + tonal component at 200Hz
        const tonal = Math.sin(2 * Math.PI * 200 * i / SAMPLE_RATE) * 0.15;
        audio[offset + i] += (noise() * 0.4 + tonal) * env * velocity;
      }
    }
  } else if (fillType === 'tom-cascade') {
    // 4 descending toms over 2 beats
    const tomFreqs = [200, 150, 120, 80];
    const tomDuration = fillDuration / 4;
    for (let t = 0; t < tomFreqs.length; t++) {
      const tomAudio = generateTom({ freq: tomFreqs[t], duration: tomDuration, gain: 0.5 + 0.1 * t });
      const offset = Math.floor(t * (fillSamples / 4));
      for (let i = 0; i < tomAudio.length && offset + i < fillSamples; i++) {
        audio[offset + i] += tomAudio[i];
      }
    }
  } else if (fillType === 'kick-buildup') {
    // Kick hits with doubling speed: quarter → 8th → 16th → 32nd in last 2 beats
    const divisions = [1, 2, 4, 8]; // Number of hits per segment
    const segmentSamples = Math.floor(fillSamples / divisions.length);
    for (let seg = 0; seg < divisions.length; seg++) {
      const numHits = divisions[seg];
      const hitGap = Math.floor(segmentSamples / numHits);
      for (let h = 0; h < numHits; h++) {
        const offset = seg * segmentSamples + h * hitGap;
        const hitDuration = Math.floor(SAMPLE_RATE * 0.03);
        const velocity = 0.4 + 0.15 * seg;
        for (let i = 0; i < hitDuration && offset + i < fillSamples; i++) {
          const t = i / SAMPLE_RATE;
          const pitchEnv = 60 + 20 * Math.exp(-t * 30);
          audio[offset + i] += Math.sin(2 * Math.PI * pitchEnv * t) * Math.exp(-t * 12) * velocity;
        }
      }
    }
  } else if (fillType === 'simple-fill') {
    // Simple 2-hit fill for gentle genres
    const hitPositions = [0, Math.floor(fillSamples * 0.5)];
    for (const offset of hitPositions) {
      const hitDuration = Math.floor(SAMPLE_RATE * 0.05);
      for (let i = 0; i < hitDuration && offset + i < fillSamples; i++) {
        const env = Math.exp(-i / (SAMPLE_RATE * 0.02));
        audio[offset + i] += noise() * env * 0.25;
      }
    }
  }

  return { type: fillType, audio, offsetBeats: -2 };
}

/**
 * Generate a noise riser (ascending filtered white noise) for buildup sections.
 * Creates the "whoosh" that builds tension before a drop.
 * Two cascaded filters for steeper sweep, pitched sine underneath, exponential amplitude.
 *
 * @param {number} duration - Duration in seconds
 * @param {number} gain - Output gain (0-1)
 * @returns {Float32Array}
 */
export function generateNoiseRiser(duration, gain = 0.3) {
  const numSamples = durationToSamples(duration);
  const audio = new Float32Array(numSamples);

  // Two cascaded one-pole filters for steeper sweep
  let filterState1 = 0;
  let filterState2 = 0;

  for (let i = 0; i < numSamples; i++) {
    const progress = i / numSamples;

    // Exponential amplitude ramp: Math.pow(progress, 4) for dramatic build
    const amplitude = Math.pow(progress, 4) * gain;

    // Filter cutoff: sweeps from 200Hz to 10000Hz
    const cutoff = 200 + 9800 * progress * progress;
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / SAMPLE_RATE;
    const alpha = dt / (rc + dt);

    // Cascaded filtering for steeper slope
    const raw = noise();
    filterState1 += alpha * (raw - filterState1);
    filterState2 += alpha * (filterState1 - filterState2);

    // Pitched sine sweep underneath (100Hz → 2kHz)
    const sineFreq = 100 + 1900 * progress * progress;
    const sineSweep = Math.sin(2 * Math.PI * sineFreq * i / SAMPLE_RATE) * 0.2 * progress;

    audio[i] = (filterState2 + sineSweep) * amplitude;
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
