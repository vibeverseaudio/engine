/**
 * Markov Chain Melody Generator
 *
 * Uses transition probability matrices to generate melodies that
 * feel natural and musical. Supports multiple styles.
 *
 * Features:
 * - 2nd-order Markov chains (bigram context: last two intervals)
 * - 1st-order fallback when bigram not found
 * - Scale-aware generation (constrains to valid notes)
 * - Chord-aware melody (bias toward chord tones on strong beats)
 * - Phrase boundaries with breathing room
 * - Rhythm pattern generation with Markov chains
 * - Motif development (repeat/vary themes)
 * - Contour shaping (controls overall melodic direction)
 */

import { getScale } from '../utils/music-theory.js';

/**
 * 1st-order transition matrices (fallback).
 * Keys are scale degree intervals, values are probability distributions.
 */
const STYLE_MATRICES = {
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

  lofi: {
    '-3': { '-1': 0.4, '0': 0.2, '1': 0.3, '2': 0.1 },
    '-2': { '-1': 0.35, '0': 0.2, '1': 0.3, '2': 0.15 },
    '-1': { '-2': 0.1, '-1': 0.15, '0': 0.2, '1': 0.35, '2': 0.15, '3': 0.05 },
    '0':  { '-2': 0.15, '-1': 0.3, '0': 0.1, '1': 0.3, '2': 0.15 },
    '1':  { '-3': 0.05, '-2': 0.15, '-1': 0.35, '0': 0.15, '1': 0.15, '2': 0.15 },
    '2':  { '-2': 0.2, '-1': 0.4, '0': 0.15, '1': 0.15, '2': 0.1 },
    '3':  { '-2': 0.3, '-1': 0.35, '0': 0.15, '1': 0.15, '2': 0.05 },
  },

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
 * 2nd-order Markov matrices.
 * Keyed by "prevInterval,currentInterval" → next interval distribution.
 * Encodes musical intuition: two steps in same direction → prefer direction change.
 */
const SECOND_ORDER_MATRICES = {
  pop: {
    // Two ascending steps → strongly prefer descent or rest
    '1,1':   { '-2': 0.25, '-1': 0.35, '0': 0.15, '1': 0.15, '2': 0.1 },
    '1,2':   { '-3': 0.15, '-2': 0.3, '-1': 0.3, '0': 0.15, '1': 0.1 },
    '2,1':   { '-2': 0.2, '-1': 0.35, '0': 0.2, '1': 0.15, '2': 0.1 },
    '2,2':   { '-3': 0.2, '-2': 0.35, '-1': 0.25, '0': 0.15, '1': 0.05 },
    // Two descending steps → prefer ascent
    '-1,-1': { '-2': 0.1, '-1': 0.15, '0': 0.15, '1': 0.35, '2': 0.25 },
    '-1,-2': { '-1': 0.1, '0': 0.15, '1': 0.3, '2': 0.3, '3': 0.15 },
    '-2,-1': { '-1': 0.1, '0': 0.2, '1': 0.35, '2': 0.2, '3': 0.15 },
    '-2,-2': { '-1': 0.05, '0': 0.15, '1': 0.25, '2': 0.35, '3': 0.2 },
    // Step then leap → resolve back
    '1,3':   { '-3': 0.2, '-2': 0.35, '-1': 0.25, '0': 0.15, '1': 0.05 },
    '-1,-3': { '1': 0.25, '2': 0.35, '3': 0.2, '0': 0.15, '-1': 0.05 },
    // Leap then step → continue or settle
    '3,1':   { '-2': 0.2, '-1': 0.3, '0': 0.2, '1': 0.2, '2': 0.1 },
    '-3,-1': { '-1': 0.1, '0': 0.2, '1': 0.3, '2': 0.2, '3': 0.2 },
    // Repeated note → move somewhere
    '0,0':   { '-2': 0.15, '-1': 0.25, '1': 0.35, '2': 0.2, '3': 0.05 },
    '0,1':   { '-2': 0.1, '-1': 0.2, '0': 0.15, '1': 0.3, '2': 0.2, '3': 0.05 },
    '0,-1':  { '-3': 0.05, '-2': 0.2, '-1': 0.3, '0': 0.15, '1': 0.2, '2': 0.1 },
    // Direction change (V-shape / peak)
    '1,-1':  { '-2': 0.15, '-1': 0.2, '0': 0.2, '1': 0.25, '2': 0.15, '3': 0.05 },
    '-1,1':  { '-3': 0.05, '-2': 0.15, '-1': 0.25, '0': 0.2, '1': 0.2, '2': 0.15 },
    '2,-1':  { '-2': 0.15, '-1': 0.25, '0': 0.2, '1': 0.2, '2': 0.15, '3': 0.05 },
    '-2,1':  { '-3': 0.05, '-2': 0.15, '-1': 0.2, '0': 0.2, '1': 0.25, '2': 0.15 },
  },

  lofi: {
    '1,1':   { '-2': 0.2, '-1': 0.4, '0': 0.2, '1': 0.15, '2': 0.05 },
    '-1,-1': { '-2': 0.05, '-1': 0.15, '0': 0.2, '1': 0.4, '2': 0.2 },
    '0,0':   { '-1': 0.3, '0': 0.1, '1': 0.35, '2': 0.15, '-2': 0.1 },
    '1,-1':  { '-1': 0.25, '0': 0.25, '1': 0.3, '-2': 0.1, '2': 0.1 },
    '-1,1':  { '-2': 0.1, '-1': 0.3, '0': 0.25, '1': 0.25, '2': 0.1 },
    '1,2':   { '-2': 0.25, '-1': 0.35, '0': 0.2, '1': 0.15, '2': 0.05 },
    '-1,-2': { '1': 0.35, '2': 0.25, '0': 0.2, '-1': 0.15, '-2': 0.05 },
    '2,1':   { '-2': 0.2, '-1': 0.35, '0': 0.25, '1': 0.15, '2': 0.05 },
    '-2,-1': { '1': 0.35, '2': 0.2, '0': 0.25, '-1': 0.15, '-2': 0.05 },
  },

  edm: {
    '2,2':   { '-4': 0.15, '-3': 0.25, '-2': 0.3, '0': 0.15, '2': 0.15 },
    '-2,-2': { '2': 0.3, '3': 0.25, '4': 0.15, '0': 0.15, '-2': 0.15 },
    '1,2':   { '-3': 0.15, '-2': 0.25, '0': 0.1, '2': 0.25, '3': 0.25 },
    '-1,-2': { '2': 0.25, '3': 0.25, '0': 0.1, '-2': 0.25, '-3': 0.15 },
    '3,1':   { '-3': 0.2, '-2': 0.25, '-1': 0.2, '0': 0.15, '2': 0.2 },
    '-3,-1': { '2': 0.25, '3': 0.2, '1': 0.2, '0': 0.15, '-2': 0.2 },
    '0,0':   { '-3': 0.1, '-2': 0.15, '2': 0.3, '3': 0.25, '4': 0.2 },
    '2,-2':  { '-2': 0.15, '0': 0.15, '2': 0.3, '3': 0.25, '4': 0.15 },
    '-2,2':  { '-4': 0.15, '-3': 0.25, '-2': 0.3, '0': 0.15, '2': 0.15 },
  },

  hiphop: {
    '1,1':   { '-2': 0.2, '-1': 0.3, '0': 0.2, '1': 0.2, '2': 0.1 },
    '-1,-1': { '-2': 0.1, '-1': 0.2, '0': 0.2, '1': 0.3, '2': 0.2 },
    '2,1':   { '-2': 0.25, '-1': 0.3, '0': 0.2, '1': 0.15, '2': 0.1 },
    '-2,-1': { '1': 0.3, '2': 0.25, '0': 0.2, '-1': 0.15, '-2': 0.1 },
    '0,0':   { '-2': 0.15, '-1': 0.2, '1': 0.3, '2': 0.25, '4': 0.1 },
    '1,-1':  { '-2': 0.15, '-1': 0.2, '0': 0.2, '1': 0.25, '2': 0.2 },
    '-1,1':  { '-2': 0.2, '-1': 0.25, '0': 0.2, '1': 0.2, '2': 0.15 },
    '2,-2':  { '-1': 0.2, '0': 0.2, '1': 0.25, '2': 0.2, '-2': 0.15 },
    '-2,2':  { '-2': 0.15, '-1': 0.2, '0': 0.2, '1': 0.25, '2': 0.2 },
  },
};

/**
 * Rhythm pattern Markov chains.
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
 * Extract just the note name (no octave) from a full note string like "C#5".
 */
function noteNameOnly(note) {
  const match = note.match(/^([A-G][#b]?)/);
  return match ? match[1] : note;
}

/**
 * Check if a note is a chord tone.
 */
function isChordTone(noteName, chordNotes) {
  const name = noteNameOnly(noteName);
  return chordNotes.some(cn => noteNameOnly(cn) === name);
}

/**
 * Markov melody generator with 2nd-order chains and chord awareness.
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
    this.matrix2 = SECOND_ORDER_MATRICES[this.style] || SECOND_ORDER_MATRICES.pop;
  }

  /**
   * Generate a sequence of scale degree indices using 2nd-order Markov chain.
   * Falls back to 1st-order when bigram context not found.
   *
   * @param {number} length - Number of steps to generate
   * @param {Object} opts
   * @param {number} opts.startDegree - Starting scale degree index
   * @param {string} opts.contour - Melodic contour
   * @param {boolean} opts.resolveToRoot - Whether to end on root note
   * @param {Array} opts.chords - Chord progression for chord-aware bias
   * @param {number} opts.stepsPerChord - Steps per chord change
   * @returns {number[]} Array of scale degree indices
   */
  generatePitchSequence(length, opts = {}) {
    const {
      startDegree = Math.floor(this.scaleNotes.length / 2),
      contour = 'arch',
      resolveToRoot = true,
      chords = null,
      stepsPerChord = 16,
    } = opts;

    const sequence = [startDegree];
    let currentDegree = startDegree;
    let prevInterval = '0';
    let lastInterval = '0';

    for (let i = 1; i < length; i++) {
      // Try 2nd-order lookup first
      const bigramKey = `${prevInterval},${lastInterval}`;
      let transitions = this.matrix2[bigramKey];

      // Fallback to 1st-order
      if (!transitions) {
        transitions = this.matrix[lastInterval] || this.matrix['0'];
      }

      // Apply contour bias
      let biased = this.applyContourBias(transitions, i, length, contour, currentDegree);

      // Apply chord-tone bias on strong beats
      if (chords && chords.length > 0) {
        biased = this.applyChordBias(biased, i, currentDegree, chords, stepsPerChord);
      }

      // Apply phrase boundary bias
      biased = this.applyPhraseBias(biased, i, length);

      // Sample next interval
      const interval = parseInt(sampleDistribution(biased));

      // Apply interval and clamp to range
      let nextDegree = currentDegree + interval;
      nextDegree = Math.max(0, Math.min(this.scaleNotes.length - 1, nextDegree));

      // Resolve to root on last note if requested
      if (resolveToRoot && i === length - 1) {
        const rootIdx = this.scaleNotes.findIndex(n => n.startsWith(this.key) && n !== this.key);
        if (rootIdx >= 0) {
          nextDegree = rootIdx;
        }
      }

      sequence.push(nextDegree);
      prevInterval = lastInterval;
      lastInterval = String(nextDegree - currentDegree);
      currentDegree = nextDegree;
    }

    return sequence;
  }

  /**
   * Apply chord-tone bias: on strong beats (1, 3), bias toward chord tones.
   * On weak beats, allow passing tones.
   */
  applyChordBias(transitions, stepIndex, currentDegree, chords, stepsPerChord) {
    const beatPosition = stepIndex % 16;
    const isStrongBeat = (beatPosition % 4 === 0);
    if (!isStrongBeat) return transitions;

    const chordIdx = Math.floor(stepIndex / stepsPerChord) % chords.length;
    const chord = chords[chordIdx];
    if (!chord || !chord.notes) return transitions;

    const biased = { ...transitions };
    const chordToneBias = 2.0; // Boost chord tones on strong beats

    for (const [interval, prob] of Object.entries(biased)) {
      const targetDegree = currentDegree + parseInt(interval);
      if (targetDegree >= 0 && targetDegree < this.scaleNotes.length) {
        const targetNote = this.scaleNotes[targetDegree];
        if (isChordTone(targetNote, chord.notes)) {
          biased[interval] = prob * chordToneBias;
        }
      }
    }

    return biased;
  }

  /**
   * Apply phrase boundary behavior: at 2-bar or 4-bar boundaries,
   * bias toward resting (small intervals) and resolution.
   */
  applyPhraseBias(transitions, stepIndex, _totalLength) {
    const barPosition = stepIndex % 32; // 2-bar phrase
    const fourBarPosition = stepIndex % 64; // 4-bar phrase

    // Near end of 2-bar phrase: bias toward small intervals (settling)
    if (barPosition >= 28 && barPosition <= 31) {
      const biased = { ...transitions };
      for (const [interval, prob] of Object.entries(biased)) {
        const absInt = Math.abs(parseInt(interval));
        // Prefer small intervals near phrase end
        if (absInt <= 1) {
          biased[interval] = prob * 1.8;
        } else if (absInt >= 3) {
          biased[interval] = prob * 0.4;
        }
      }
      return biased;
    }

    // First step of new 4-bar phrase: allow more freedom (new phrase energy)
    if (fourBarPosition === 0 && stepIndex > 0) {
      const biased = { ...transitions };
      for (const [interval, prob] of Object.entries(biased)) {
        const absInt = Math.abs(parseInt(interval));
        if (absInt >= 2) {
          biased[interval] = prob * 1.3; // Slightly more leaps to start phrases
        }
      }
      return biased;
    }

    return transitions;
  }

  /**
   * Apply melodic contour bias to transition probabilities.
   */
  applyContourBias(transitions, position, totalLength, contour, currentDegree) {
    const progress = position / totalLength;
    const biased = { ...transitions };
    const midpoint = this.scaleNotes.length / 2;
    const bias = 1.5;

    for (const [interval, prob] of Object.entries(biased)) {
      const intVal = parseInt(interval);
      let modifier = 1.0;

      switch (contour) {
        case 'arch':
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

        case 'wave': {
          const target = Math.sin(progress * Math.PI * 2) > 0;
          if (target) {
            modifier = intVal > 0 ? bias : 1 / bias;
          } else {
            modifier = intVal < 0 ? bias : 1 / bias;
          }
          break;
        }

        case 'flat':
        default:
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
   * Inserts brief rests at phrase boundaries for breathing room.
   */
  generateRhythmSequence(steps, rhythmStyle = 'flowing') {
    const matrix = RHYTHM_MATRICES[rhythmStyle] || RHYTHM_MATRICES.flowing;
    const sequence = [];
    let state = 'hit';

    for (let i = 0; i < steps; i++) {
      // Phrase boundary rest: 1-2 steps of silence between 2-bar phrases
      const barPosition = i % 32;
      if (barPosition >= 31 && i > 0 && i < steps - 1) {
        sequence.push({ type: 'rest', velocity: 0 });
        state = 'rest';
        continue;
      }

      const transitions = matrix[state];
      state = sampleDistribution(transitions);

      // Emphasize downbeats
      let velocity = 0.6 + Math.random() * 0.4;
      if (i % 16 === 0) velocity = Math.min(1.0, velocity + 0.2);
      else if (i % 4 === 0) velocity = Math.min(1.0, velocity + 0.1);
      else if (i % 8 === 0) velocity = Math.min(1.0, velocity + 0.15);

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
   * @param {Array} opts.chords - Chord progression for chord-aware generation
   * @param {number} opts.stepsPerChord - Steps per chord change
   * @returns {Array<{note: string|null, velocity: number, stepIndex: number}>}
   */
  generateMelody(bars, opts = {}) {
    const {
      rhythmStyle = 'flowing',
      contour = 'arch',
      useMotifs = true,
      chords = null,
      stepsPerChord = 16,
    } = opts;

    const totalSteps = bars * 16;

    // Generate pitch and rhythm sequences
    const pitchSeq = this.generatePitchSequence(totalSteps, {
      contour,
      chords,
      stepsPerChord,
    });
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
        melody.push({
          note: null,
          velocity: 0,
          stepIndex: i,
        });
      } else {
        melody.push({
          note: null,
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

    const motifLength = 4 + Math.floor(Math.random() * 5);
    const motif = pitchSeq.slice(0, motifLength);

    for (let bar = 1; bar < bars; bar++) {
      if (Math.random() < 0.5) continue;

      const barStart = bar * 16;
      const variation = Math.random();

      for (let i = 0; i < motifLength && (barStart + i) < pitchSeq.length; i++) {
        if (variation < 0.3) {
          pitchSeq[barStart + i] = motif[i];
        } else if (variation < 0.6) {
          pitchSeq[barStart + i] = Math.min(pitchSeq.length - 1, motif[i] + 2);
        } else if (variation < 0.8) {
          pitchSeq[barStart + i] = Math.max(0, motif[i] - 2);
        } else {
          const center = motif[0];
          pitchSeq[barStart + i] = center - (motif[i] - center);
          pitchSeq[barStart + i] = Math.max(0, Math.min(pitchSeq.length - 1, pitchSeq[barStart + i]));
        }
      }
    }
  }
}

export { STYLE_MATRICES, SECOND_ORDER_MATRICES, RHYTHM_MATRICES, sampleDistribution };
