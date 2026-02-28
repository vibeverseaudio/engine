/**
 * Markov Chain Melody Generator
 *
 * Uses transition probability matrices to generate melodies that
 * feel natural and musical. Supports multiple styles by training
 * on different seed patterns.
 *
 * Features:
 * - First-order and second-order Markov chains
 * - Scale-aware generation (constrains to valid notes)
 * - Rhythm pattern generation with Markov chains
 * - Motif development (repeat/vary themes)
 * - Contour shaping (controls overall melodic direction)
 */

import { getScale, noteToFreq, pick } from '../utils/music-theory.js';

/**
 * Pre-built transition matrices for different musical styles.
 * Keys are scale degree intervals, values are probability distributions
 * for the next interval. Intervals are relative to current position in scale.
 */
const STYLE_MATRICES = {
  // Pop: mostly stepwise, occasional thirds, rare larger leaps
  pop: {
    '-4': { '-2': 0.1, '-1': 0.3, '0': 0.1, '1': 0.3, '2': 0.2 },
    '-3': { '-2': 0.1, '-1': 0.4, '0': 0.1, '1': 0.3, '2': 0.1 },
    '-2': { '-1': 0.3, '0': 0.15, '1': 0.35, '2': 0.15, '3': 0.05 },
    '-1': { '-2': 0.1, '-1': 0.1, '0': 0.15, '1': 0.4, '2': 0.2, '3': 0.05 },
    '0':  { '-2': 0.1, '-1': 0.25, '0': 0.05, '1': 0.35, '2': 0.2, '3': 0.05 },
    '1':  { '-3': 0.05, '-2': 0.15, '-1': 0.3, '0': 0.15, '1': 0.15, '2': 0.15, '3': 0.05 },
    '2':  { '-3': 0.05, '-2': 0.2, '-1': 0.35, '0': 0.1, '1': 0.2, '2': 0.1 },
    '3':  { '-3': 0.1, '-2': 0.3, '-1': 0.3, '0': 0.1, '1': 0.15, '2': 0.05 },
    '4':  { '-3': 0.15, '-2': 0.3, '-1': 0.3, '0': 0.1, '1': 0.1, '2': 0.05 },
  },

  // Lofi: smooth, lots of small intervals, chromatic feel
  lofi: {
    '-3': { '-1': 0.4, '0': 0.2, '1': 0.3, '2': 0.1 },
    '-2': { '-1': 0.35, '0': 0.2, '1': 0.3, '2': 0.15 },
    '-1': { '-2': 0.1, '-1': 0.15, '0': 0.2, '1': 0.35, '2': 0.15, '3': 0.05 },
    '0':  { '-2': 0.15, '-1': 0.3, '0': 0.1, '1': 0.3, '2': 0.15 },
    '1':  { '-3': 0.05, '-2': 0.15, '-1': 0.35, '0': 0.15, '1': 0.15, '2': 0.15 },
    '2':  { '-2': 0.2, '-1': 0.4, '0': 0.15, '1': 0.15, '2': 0.1 },
    '3':  { '-2': 0.3, '-1': 0.35, '0': 0.15, '1': 0.15, '2': 0.05 },
  },

  // EDM: bigger intervals, arpeggiated feel, more jumps
  edm: {
    '-4': { '-2': 0.1, '0': 0.1, '2': 0.3, '3': 0.3, '4': 0.2 },
    '-3': { '-2': 0.1, '0': 0.15, '2': 0.25, '3': 0.3, '4': 0.2 },
    '-2': { '-1': 0.15, '0': 0.1, '1': 0.15, '2': 0.3, '3': 0.2, '4': 0.1 },
    '-1': { '-2': 0.1, '0': 0.1, '1': 0.2, '2': 0.3, '3': 0.2, '4': 0.1 },
    '0':  { '-3': 0.1, '-2': 0.15, '0': 0.05, '2': 0.3, '3': 0.25, '4': 0.15 },
    '1':  { '-4': 0.1, '-3': 0.15, '-2': 0.2, '0': 0.1, '1': 0.15, '2': 0.2, '3': 0.1 },
    '2':  { '-4': 0.1, '-3': 0.2, '-2': 0.25, '-1': 0.15, '0': 0.1, '1': 0.1, '2': 0.1 },
    '3':  { '-4': 0.15, '-3': 0.25, '-2': 0.25, '-1': 0.15, '0': 0.1, '1': 0.1 },
    '4':  { '-4': 0.2, '-3': 0.3, '-2': 0.25, '-1': 0.15, '0': 0.1 },
  },

  // Hip-hop: pentatonic-feeling, rhythmic focus, some large jumps
  hiphop: {
    '-4': { '-1': 0.2, '1': 0.3, '2': 0.3, '4': 0.2 },
    '-2': { '-2': 0.1, '-1': 0.2, '0': 0.15, '1': 0.25, '2': 0.2, '3': 0.1 },
    '-1': { '-2': 0.15, '0': 0.2, '1': 0.3, '2': 0.2, '3': 0.15 },
    '0':  { '-2': 0.15, '-1': 0.2, '0': 0.1, '1': 0.25, '2': 0.2, '3': 0.1 },
    '1':  { '-3': 0.1, '-2': 0.2, '-1': 0.25, '0': 0.15, '1': 0.15, '2': 0.15 },
    '2':  { '-3': 0.15, '-2': 0.25, '-1': 0.25, '0': 0.15, '1': 0.1, '2': 0.1 },
    '4':  { '-4': 0.2, '-2': 0.3, '-1': 0.2, '1': 0.2, '2': 0.1 },
  },
};

/**
 * Rhythm pattern Markov chains.
 * States: 'hit', 'rest', 'tie' (sustain previous note).
 * Values represent probability of transitioning to [hit, rest, tie].
 */
const RHYTHM_MATRICES = {
  flowing: {
    hit:  { hit: 0.5,  rest: 0.2, tie: 0.3 },
    rest: { hit: 0.7,  rest: 0.2, tie: 0.1 },
    tie:  { hit: 0.4,  rest: 0.3, tie: 0.3 },
  },
  staccato: {
    hit:  { hit: 0.3,  rest: 0.6, tie: 0.1 },
    rest: { hit: 0.8,  rest: 0.15, tie: 0.05 },
    tie:  { hit: 0.5,  rest: 0.4, tie: 0.1 },
  },
  legato: {
    hit:  { hit: 0.25, rest: 0.1, tie: 0.65 },
    rest: { hit: 0.8,  rest: 0.1, tie: 0.1 },
    tie:  { hit: 0.2,  rest: 0.1, tie: 0.7 },
  },
  syncopated: {
    hit:  { hit: 0.2,  rest: 0.45, tie: 0.35 },
    rest: { hit: 0.75, rest: 0.15, tie: 0.1 },
    tie:  { hit: 0.35, rest: 0.4, tie: 0.25 },
  },
};

/**
 * Sample from a probability distribution object.
 * @param {Object} distribution - { state: probability, ... }
 * @returns {string} Selected state
 */
function sampleDistribution(distribution) {
  const entries = Object.entries(distribution);
  const total = entries.reduce((sum, [, p]) => sum + p, 0);
  let r = Math.random() * total;

  for (const [state, prob] of entries) {
    r -= prob;
    if (r <= 0) return state;
  }

  return entries[entries.length - 1][0];
}

/**
 * Markov melody generator.
 */
export class MarkovMelody {
  /**
   * @param {Object} opts
   * @param {string} opts.key - Musical key (e.g. 'C', 'F#')
   * @param {string} opts.scale - Scale name (e.g. 'major', 'pentatonicMinor')
   * @param {string} opts.style - Style matrix to use ('pop', 'lofi', 'edm', 'hiphop')
   * @param {number} opts.octave - Base octave for melody (default: 5)
   * @param {number} opts.range - Number of scale degrees to span (default: 10)
   */
  constructor(opts = {}) {
    this.key = opts.key || 'C';
    this.scaleName = opts.scale || 'major';
    this.style = opts.style || 'pop';
    this.octave = opts.octave || 5;
    this.range = opts.range || 10;

    // Build full scale across octaves
    const baseScale = getScale(this.key, this.scaleName);
    this.scaleNotes = [];
    for (let oct = this.octave - 1; oct <= this.octave + 1; oct++) {
      for (const note of baseScale) {
        this.scaleNotes.push(`${note}${oct}`);
      }
    }

    this.matrix = STYLE_MATRICES[this.style] || STYLE_MATRICES.pop;
  }

  /**
   * Generate a sequence of scale degree indices using Markov chain.
   *
   * @param {number} length - Number of steps to generate
   * @param {Object} opts
   * @param {number} opts.startDegree - Starting scale degree index
   * @param {string} opts.contour - Melodic contour: 'arch', 'descending', 'ascending', 'flat'
   * @param {boolean} opts.resolveToRoot - Whether to end on root note
   * @returns {number[]} Array of scale degree indices
   */
  generatePitchSequence(length, opts = {}) {
    const {
      startDegree = Math.floor(this.scaleNotes.length / 2),
      contour = 'arch',
      resolveToRoot = true,
    } = opts;

    const sequence = [startDegree];
    let currentDegree = startDegree;
    let lastInterval = '0';

    for (let i = 1; i < length; i++) {
      // Get transition probabilities
      const transitions = this.matrix[lastInterval] || this.matrix['0'];

      // Apply contour bias
      const biased = this.applyContourBias(transitions, i, length, contour, currentDegree);

      // Sample next interval
      const interval = parseInt(sampleDistribution(biased));

      // Apply interval and clamp to range
      let nextDegree = currentDegree + interval;
      nextDegree = Math.max(0, Math.min(this.scaleNotes.length - 1, nextDegree));

      // Resolve to root on last note if requested
      if (resolveToRoot && i === length - 1) {
        // Find nearest root note
        const baseScale = getScale(this.key, this.scaleName);
        const rootIdx = this.scaleNotes.findIndex(n => n.startsWith(this.key) && n !== this.key);
        if (rootIdx >= 0) {
          nextDegree = rootIdx;
        }
      }

      sequence.push(nextDegree);
      lastInterval = String(nextDegree - currentDegree);
      currentDegree = nextDegree;
    }

    return sequence;
  }

  /**
   * Apply melodic contour bias to transition probabilities.
   */
  applyContourBias(transitions, position, totalLength, contour, currentDegree) {
    const progress = position / totalLength;
    const biased = { ...transitions };
    const midpoint = this.scaleNotes.length / 2;
    const bias = 1.5; // Strength of contour influence

    for (const [interval, prob] of Object.entries(biased)) {
      const intVal = parseInt(interval);
      let modifier = 1.0;

      switch (contour) {
        case 'arch':
          // Rise in first half, fall in second half
          if (progress < 0.5) {
            modifier = intVal > 0 ? bias : 1 / bias;
          } else {
            modifier = intVal < 0 ? bias : 1 / bias;
          }
          break;

        case 'ascending':
          modifier = intVal > 0 ? bias : intVal < 0 ? 1 / bias : 1;
          break;

        case 'descending':
          modifier = intVal < 0 ? bias : intVal > 0 ? 1 / bias : 1;
          break;

        case 'wave':
          // Sinusoidal contour
          const target = Math.sin(progress * Math.PI * 2) > 0;
          if (target) {
            modifier = intVal > 0 ? bias : 1 / bias;
          } else {
            modifier = intVal < 0 ? bias : 1 / bias;
          }
          break;

        case 'flat':
        default:
          // Gently pull toward center
          if (currentDegree > midpoint + 3 && intVal < 0) modifier = bias;
          if (currentDegree < midpoint - 3 && intVal > 0) modifier = bias;
          break;
      }

      biased[interval] = prob * modifier;
    }

    return biased;
  }

  /**
   * Generate a rhythm sequence using Markov chain.
   *
   * @param {number} steps - Number of 16th-note steps
   * @param {string} rhythmStyle - 'flowing', 'staccato', 'legato', 'syncopated'
   * @returns {Array<{type: string, velocity: number}>}
   */
  generateRhythmSequence(steps, rhythmStyle = 'flowing') {
    const matrix = RHYTHM_MATRICES[rhythmStyle] || RHYTHM_MATRICES.flowing;
    const sequence = [];
    let state = 'hit'; // Always start with a hit

    for (let i = 0; i < steps; i++) {
      const transitions = matrix[state];
      state = sampleDistribution(transitions);

      // Emphasize downbeats
      let velocity = 0.6 + Math.random() * 0.4;
      if (i % 16 === 0) velocity = Math.min(1.0, velocity + 0.2); // Beat 1
      else if (i % 4 === 0) velocity = Math.min(1.0, velocity + 0.1); // Quarter notes
      else if (i % 8 === 0) velocity = Math.min(1.0, velocity + 0.15); // Half notes

      sequence.push({ type: state, velocity });
    }

    return sequence;
  }

  /**
   * Generate a complete melody with both pitch and rhythm.
   *
   * @param {number} bars - Number of bars
   * @param {Object} opts
   * @param {string} opts.rhythmStyle - Rhythm feel
   * @param {string} opts.contour - Melodic shape
   * @param {boolean} opts.useMotifs - Repeat/vary short phrases
   * @returns {Array<{note: string|null, velocity: number, duration: number}>}
   */
  generateMelody(bars, opts = {}) {
    const {
      rhythmStyle = 'flowing',
      contour = 'arch',
      useMotifs = true,
    } = opts;

    const totalSteps = bars * 16; // 16th notes

    // Generate pitch and rhythm sequences
    const pitchSeq = this.generatePitchSequence(totalSteps, { contour });
    const rhythmSeq = this.generateRhythmSequence(totalSteps, rhythmStyle);

    // Apply motif development if enabled
    if (useMotifs) {
      this.applyMotifs(pitchSeq, bars);
    }

    // Combine pitch and rhythm
    const melody = [];
    for (let i = 0; i < totalSteps; i++) {
      const rhythm = rhythmSeq[i];

      if (rhythm.type === 'hit') {
        melody.push({
          note: this.scaleNotes[pitchSeq[i]],
          velocity: rhythm.velocity,
          stepIndex: i,
        });
      } else if (rhythm.type === 'tie' && melody.length > 0) {
        // Extend previous note (handled in rendering)
        melody.push({
          note: null, // tie - sustain previous
          velocity: 0,
          stepIndex: i,
        });
      } else {
        melody.push({
          note: null, // rest
          velocity: 0,
          stepIndex: i,
        });
      }
    }

    return melody;
  }

  /**
   * Apply motif development - repeat and slightly vary short phrases.
   */
  applyMotifs(pitchSeq, bars) {
    if (bars < 2) return;

    // Extract a 4-step motif from bar 1
    const motifLength = 4 + Math.floor(Math.random() * 5); // 4-8 steps
    const motif = pitchSeq.slice(0, motifLength);

    // Repeat motif with variations in subsequent bars
    for (let bar = 1; bar < bars; bar++) {
      if (Math.random() < 0.5) continue; // 50% chance to repeat motif

      const barStart = bar * 16;
      const variation = Math.random();

      for (let i = 0; i < motifLength && (barStart + i) < pitchSeq.length; i++) {
        if (variation < 0.3) {
          // Exact repeat
          pitchSeq[barStart + i] = motif[i];
        } else if (variation < 0.6) {
          // Transposed up
          pitchSeq[barStart + i] = Math.min(pitchSeq.length - 1, motif[i] + 2);
        } else if (variation < 0.8) {
          // Transposed down
          pitchSeq[barStart + i] = Math.max(0, motif[i] - 2);
        } else {
          // Inverted (mirror intervals)
          const center = motif[0];
          pitchSeq[barStart + i] = center - (motif[i] - center);
          pitchSeq[barStart + i] = Math.max(0, Math.min(pitchSeq.length - 1, pitchSeq[barStart + i]));
        }
      }
    }
  }
}

export { STYLE_MATRICES, RHYTHM_MATRICES, sampleDistribution };
