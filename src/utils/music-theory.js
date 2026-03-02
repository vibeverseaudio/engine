/**
 * Music theory engine - scales, chords, progressions, key relationships.
 * Used by the composer to make musically intelligent decisions.
 */

// Semitone offsets from C for each note name
const NOTE_MAP = {
  'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3,
  'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
  'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Scale intervals (semitones from root)
const SCALES = {
  major:            [0, 2, 4, 5, 7, 9, 11],
  minor:            [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor:    [0, 2, 3, 5, 7, 8, 11],
  melodicMinor:     [0, 2, 3, 5, 7, 9, 11],
  dorian:           [0, 2, 3, 5, 7, 9, 10],
  mixolydian:       [0, 2, 4, 5, 7, 9, 10],
  pentatonicMajor:  [0, 2, 4, 7, 9],
  pentatonicMinor:  [0, 3, 5, 7, 10],
  blues:            [0, 3, 5, 6, 7, 10],
};

// Common chord progressions (scale degrees, 1-indexed)
const PROGRESSIONS = {
  pop:        [[1, 'major'], [5, 'major'], [6, 'minor'], [4, 'major']],    // I-V-vi-IV
  blues:      [[1, 'dom7'],  [4, 'dom7'],  [1, 'dom7'],  [5, 'dom7']],    // I7-IV7-I7-V7
  jazz:       [[2, 'minor7'],[5, 'dom7'],  [1, 'major7'],[1, 'major7']],   // ii-V-I
  rock:       [[1, 'major'], [4, 'major'], [5, 'major'], [1, 'major']],    // I-IV-V-I
  emotional:  [[6, 'minor'], [4, 'major'], [1, 'major'], [5, 'major']],    // vi-IV-I-V
  dark:       [[1, 'minor'], [6, 'major'], [3, 'major'], [7, 'major']],    // i-VI-III-VII (natural minor)
  lofi:       [[2, 'minor7'],[5, 'dom7'],  [1, 'major7'],[6, 'minor7']],   // ii7-V7-Imaj7-vi7
  edm:        [[1, 'minor'], [6, 'major'], [7, 'major'], [4, 'minor']],    // i-VI-VII-iv
};

// Chord intervals from root
const CHORD_TYPES = {
  major:   [0, 4, 7],
  minor:   [0, 3, 7],
  dim:     [0, 3, 6],
  aug:     [0, 4, 8],
  dom7:    [0, 4, 7, 10],
  major7:  [0, 4, 7, 11],
  minor7:  [0, 3, 7, 10],
  sus2:    [0, 2, 7],
  sus4:    [0, 5, 7],
  // Extended chords — Passion Engine
  min9:    [0, 3, 7, 10, 14],
  maj9:    [0, 4, 7, 11, 14],
  dom9:    [0, 4, 7, 10, 14],
  add9:    [0, 4, 7, 14],
  min11:   [0, 3, 7, 10, 14, 17],
  maj13:   [0, 4, 7, 11, 14, 21],
};

/**
 * Convert a note name to its frequency in Hz.
 * @param {string} note - e.g. 'A4', 'C#3', 'Eb5'
 * @returns {number} Frequency in Hz
 */
export function noteToFreq(note) {
  const match = note.match(/^([A-G][#b]?)(\d)$/);
  if (!match) throw new Error(`Invalid note: ${note}`);
  const [, name, octaveStr] = match;
  const semitone = NOTE_MAP[name];
  if (semitone === undefined) throw new Error(`Unknown note name: ${name}`);
  const octave = parseInt(octaveStr);
  // A4 = 440Hz is semitone 9, octave 4
  const semitonesFromA4 = (octave - 4) * 12 + (semitone - 9);
  return 440 * Math.pow(2, semitonesFromA4 / 12);
}

/**
 * Get frequency by MIDI note number (60 = middle C).
 */
export function midiToFreq(midiNote) {
  return 440 * Math.pow(2, (midiNote - 69) / 12);
}

/**
 * Get the MIDI note number for a note name.
 */
export function noteToMidi(note) {
  const match = note.match(/^([A-G][#b]?)(\d)$/);
  if (!match) throw new Error(`Invalid note: ${note}`);
  const [, name, octaveStr] = match;
  const semitone = NOTE_MAP[name];
  const octave = parseInt(octaveStr);
  return (octave + 1) * 12 + semitone;
}

/**
 * Convert a MIDI note number to a note name string.
 * Inverse of noteToMidi: midiToNote(60) → 'C4'
 */
export function midiToNote(midi) {
  const noteIdx = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIdx]}${octave}`;
}

/**
 * Get a chord inversion by shifting bottom N notes up an octave.
 * @param {string} root - Root note name
 * @param {string} type - Chord type
 * @param {number} octave - Base octave
 * @param {number} inversion - 0=root, 1=first, 2=second, etc.
 * @returns {string[]} Note names with octaves, sorted ascending
 */
export function getChordInversion(root, type = 'major', octave = 4, inversion = 0) {
  const rootNotes = getChord(root, type, octave);
  const midiNotes = rootNotes.map(n => noteToMidi(n));

  // Shift bottom N notes up by 12 semitones
  const inv = Math.min(inversion, midiNotes.length - 1);
  for (let i = 0; i < inv; i++) {
    midiNotes[i] += 12;
  }

  // Sort ascending
  midiNotes.sort((a, b) => a - b);
  return midiNotes.map(m => midiToNote(m));
}

/**
 * Voice-lead from previous chord to next chord by choosing the inversion
 * with minimum total voice movement.
 * @param {string[]} prevNotes - Previous chord notes (e.g. ['C3','E3','G3'])
 * @param {string} nextRoot - Root note name of next chord
 * @param {string} nextType - Chord type of next chord
 * @param {number} octave - Base octave
 * @returns {string[]} Best inversion of next chord for smooth voice leading
 */
export function voiceLead(prevNotes, nextRoot, nextType, octave) {
  const prevMidi = prevNotes.map(n => noteToMidi(n));
  const intervals = CHORD_TYPES[nextType] || CHORD_TYPES.major;
  const maxInversion = intervals.length;

  let bestNotes = null;
  let bestCost = Infinity;

  for (let inv = 0; inv < maxInversion; inv++) {
    const candidate = getChordInversion(nextRoot, nextType, octave, inv);
    const candidateMidi = candidate.map(n => noteToMidi(n));

    // Compute total voice movement matched by position
    // Handle different chord sizes by comparing up to the shorter length
    const len = Math.min(prevMidi.length, candidateMidi.length);
    let cost = 0;
    for (let i = 0; i < len; i++) {
      cost += Math.abs(prevMidi[i] - candidateMidi[i]);
    }
    // Penalize extra notes lightly
    cost += Math.abs(prevMidi.length - candidateMidi.length) * 6;

    if (cost < bestCost || (cost === bestCost && candidateMidi.length > 0 &&
        Math.abs(candidateMidi[0] - prevMidi[0]) < Math.abs(noteToMidi(bestNotes[0]) - prevMidi[0]))) {
      bestCost = cost;
      bestNotes = candidate;
    }
  }

  return bestNotes || getChord(nextRoot, nextType, octave);
}

/**
 * Get the notes in a given scale.
 * @param {string} root - Root note name (e.g. 'C', 'F#')
 * @param {string} scaleName - Scale type (e.g. 'major', 'minor', 'pentatonicMinor')
 * @returns {string[]} Array of note names in the scale
 */
export function getScale(root, scaleName = 'major') {
  const intervals = SCALES[scaleName];
  if (!intervals) throw new Error(`Unknown scale: ${scaleName}`);
  const rootSemitone = NOTE_MAP[root];
  if (rootSemitone === undefined) throw new Error(`Unknown root: ${root}`);
  return intervals.map(i => NOTE_NAMES[(rootSemitone + i) % 12]);
}

/**
 * Get the notes in a chord.
 * @param {string} root - Root note name
 * @param {string} type - Chord type
 * @param {number} octave - Base octave
 * @returns {string[]} Array of note names with octaves (e.g. ['C4', 'E4', 'G4'])
 */
export function getChord(root, type = 'major', octave = 4) {
  const intervals = CHORD_TYPES[type];
  if (!intervals) throw new Error(`Unknown chord type: ${type}`);
  const rootSemitone = NOTE_MAP[root];
  return intervals.map(i => {
    const noteIdx = (rootSemitone + i) % 12;
    const oct = octave + Math.floor((rootSemitone + i) / 12);
    return `${NOTE_NAMES[noteIdx]}${oct}`;
  });
}

/**
 * Get a chord progression in a given key.
 * @param {string} key - Root note
 * @param {string} progressionName - Progression type
 * @param {string} scaleName - Scale to derive chords from
 * @returns {Array<{root: string, type: string, notes: string[]}>}
 */
export function getProgression(key, progressionName = 'pop', scaleName = 'major') {
  const progression = PROGRESSIONS[progressionName];
  if (!progression) throw new Error(`Unknown progression: ${progressionName}`);
  const scale = getScale(key, scaleName);

  return progression.map(([degree, chordType]) => {
    const root = scale[(degree - 1) % scale.length];
    return {
      root,
      type: chordType,
      notes: getChord(root, chordType, 3),
    };
  });
}

/**
 * Calculate the pitch shift ratio needed to transpose from one key to another.
 * @returns {number} Frequency multiplier
 */
export function pitchShiftRatio(fromNote, toNote) {
  const fromSemi = NOTE_MAP[fromNote];
  const toSemi = NOTE_MAP[toNote];
  if (fromSemi === undefined || toSemi === undefined) {
    throw new Error(`Unknown note: ${fromNote} or ${toNote}`);
  }
  let diff = toSemi - fromSemi;
  // Take shortest path
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  return Math.pow(2, diff / 12);
}

/**
 * Check if two keys are compatible (same or relative major/minor).
 */
export function keysCompatible(key1, key2) {
  if (key1 === key2) return true;
  // Check relative major/minor relationships
  const diff = ((NOTE_MAP[key2] - NOTE_MAP[key1]) + 12) % 12;
  return diff === 0 || diff === 3 || diff === 9 || diff === 5 || diff === 7;
}

/**
 * Get BPM-synced duration in seconds for a note value.
 */
export function noteDuration(bpm, noteValue = '1/4') {
  const beatDuration = 60 / bpm;
  const fractions = {
    '1': 4, '1/2': 2, '1/4': 1, '1/8': 0.5, '1/16': 0.25, '1/32': 0.125,
    '1/4T': 2/3, '1/8T': 1/3, // Triplets
    '1/4.': 1.5, '1/8.': 0.75, // Dotted
  };
  return beatDuration * (fractions[noteValue] || 1);
}

/**
 * Get the number of samples for a given duration at a sample rate.
 */
export function durationToSamples(durationSec, sampleRate = 44100) {
  return Math.floor(durationSec * sampleRate);
}

/**
 * Pick a random element from an array.
 */
export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Normalize a note name: convert flats to sharps for consistent internal representation.
 * e.g. Bb→A#, Db→C#, Eb→D#, Ab→G#, Gb→F#
 * @param {string} note - Note name, possibly with 'b' for flat
 * @returns {string} Normalized note name using sharps
 */
export function normalizeNoteName(note) {
  if (!note || note.length === 0) return note;

  // Capitalize first letter
  const upper = note[0].toUpperCase() + note.slice(1);

  // If it has a flat, convert to sharp equivalent
  if (upper.length >= 2 && upper[1] === 'b') {
    const flatMap = {
      'Cb': 'B', 'Db': 'C#', 'Eb': 'D#', 'Fb': 'E',
      'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#',
    };
    return flatMap[upper.slice(0, 2)] || upper;
  }

  return upper;
}

export { NOTE_MAP, NOTE_NAMES, SCALES, PROGRESSIONS, CHORD_TYPES };
