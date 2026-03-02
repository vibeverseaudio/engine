/**
 * Emotional Chord System
 *
 * Replaces the single-progression-per-song approach with:
 * - Per-section progression database (verse, chorus, bridge each have their own)
 * - Borrowed chords / modal mixture (bVI, bVII, iv from parallel minor)
 * - Secondary dominants (V/vi, V/IV, V/V)
 * - Harmonic rhythm variation (how fast chords change per section)
 * - Progression selection that ensures contrast between sections
 */

import { getScale, getChord, NOTE_MAP, NOTE_NAMES, voiceLead } from '../utils/music-theory.js';

// ─── Per-Section Progression Database ────────────────────────

/**
 * Each progression is tagged with:
 * - emotion: descriptive label
 * - energy: 0-1 energy level
 * - harmonicRhythm: how fast chords change ('double', 'whole', 'half', 'accelerating')
 * - borrowedChords: indices of chords that use borrowed/chromatic chords
 */
const SECTION_PROGRESSIONS = {
  verse: [
    {
      name: 'gentle-question',
      degrees: [[1, 'major'], [5, 'major'], [6, 'minor'], [4, 'major']],
      emotion: 'hopeful', energy: 0.4, harmonicRhythm: 'whole',
    },
    {
      name: 'introspective',
      degrees: [[6, 'minor'], [4, 'major'], [1, 'major'], [5, 'major']],
      emotion: 'reflective', energy: 0.3, harmonicRhythm: 'whole',
    },
    {
      name: 'moody-minor',
      degrees: [[1, 'minor'], [4, 'minor'], [6, 'major'], [5, 'major']],
      emotion: 'melancholy', energy: 0.35, harmonicRhythm: 'whole',
      mode: 'minor',
    },
    {
      name: 'jazz-walk',
      degrees: [[2, 'minor7'], [5, 'dom7'], [1, 'major7'], [6, 'minor7']],
      emotion: 'sophisticated', energy: 0.4, harmonicRhythm: 'whole',
    },
  ],

  chorus: [
    {
      name: 'anthemic-lift',
      degrees: [[1, 'major'], [5, 'major'], [6, 'minor'], [4, 'major']],
      emotion: 'triumphant', energy: 0.8, harmonicRhythm: 'whole',
    },
    {
      name: 'emotional-peak',
      degrees: [[4, 'major'], [1, 'major'], [5, 'major'], [6, 'minor']],
      emotion: 'powerful', energy: 0.85, harmonicRhythm: 'whole',
      borrowedChords: [], // Can be modified at selection time
    },
    {
      name: 'bittersweet-chorus',
      degrees: [[1, 'major'], [3, 'minor'], [4, 'major'], [5, 'major']],
      emotion: 'bittersweet', energy: 0.7, harmonicRhythm: 'whole',
    },
    {
      name: 'driving-chorus',
      degrees: [[1, 'major'], [4, 'major'], [6, 'minor'], [5, 'major']],
      emotion: 'energetic', energy: 0.9, harmonicRhythm: 'half',
    },
  ],

  bridge: [
    {
      name: 'surprise-bridge',
      degrees: [[4, 'minor'], [1, 'major'], [5, 'major'], [6, 'minor']],
      emotion: 'surprising', energy: 0.5, harmonicRhythm: 'whole',
    },
    {
      name: 'suspended-bridge',
      degrees: [[4, 'major'], [5, 'sus4'], [5, 'major'], [1, 'major']],
      emotion: 'suspended', energy: 0.45, harmonicRhythm: 'double',
    },
    {
      name: 'dark-detour',
      degrees: [[6, 'minor'], [4, 'minor'], [1, 'major'], [5, 'major']],
      emotion: 'dark', energy: 0.4, harmonicRhythm: 'whole',
    },
  ],

  intro: [
    {
      name: 'ambient-open',
      degrees: [[1, 'major'], [4, 'major']],
      emotion: 'atmospheric', energy: 0.2, harmonicRhythm: 'double',
    },
    {
      name: 'mysterious-intro',
      degrees: [[6, 'minor'], [4, 'major']],
      emotion: 'mysterious', energy: 0.25, harmonicRhythm: 'double',
    },
  ],

  // Drop/buildup share chorus-like progressions
  drop: [
    {
      name: 'power-drop',
      degrees: [[1, 'minor'], [6, 'major'], [7, 'major'], [4, 'minor']],
      emotion: 'intense', energy: 1.0, harmonicRhythm: 'whole',
      mode: 'minor',
    },
    {
      name: 'euphoric-drop',
      degrees: [[1, 'major'], [5, 'major'], [6, 'minor'], [4, 'major']],
      emotion: 'euphoric', energy: 0.95, harmonicRhythm: 'half',
    },
  ],

  buildup: [
    {
      name: 'tension-build',
      degrees: [[4, 'minor'], [5, 'major']],
      emotion: 'tense', energy: 0.7, harmonicRhythm: 'accelerating',
    },
  ],

  breakdown: [
    {
      name: 'stripped-back',
      degrees: [[6, 'minor'], [4, 'major']],
      emotion: 'vulnerable', energy: 0.2, harmonicRhythm: 'double',
    },
  ],

  outro: [
    {
      name: 'gentle-fade',
      degrees: [[4, 'major'], [1, 'major']],
      emotion: 'peaceful', energy: 0.15, harmonicRhythm: 'double',
    },
    {
      name: 'resolved-outro',
      degrees: [[5, 'major'], [1, 'major']],
      emotion: 'resolved', energy: 0.2, harmonicRhythm: 'double',
    },
  ],
};

// ─── Harmonic Rhythm ─────────────────────────────────────────

/**
 * How many beats each chord lasts based on harmonic rhythm tag.
 * Returned as array of beat counts per chord in the progression.
 */
export function getHarmonicRhythm(rhythmType, chordCount) {
  switch (rhythmType) {
    case 'double':
      // 8 beats per chord (2 bars of 4/4)
      return new Array(chordCount).fill(8);
    case 'whole':
      // 4 beats per chord (1 bar of 4/4) — standard
      return new Array(chordCount).fill(4);
    case 'half':
      // 2 beats per chord (half bar)
      return new Array(chordCount).fill(2);
    case 'accelerating': {
      // Start slow, speed up: [8, 4, 2, 2] pattern
      const pattern = [8, 4, 2, 2];
      return Array.from({ length: chordCount }, (_, i) => pattern[i % pattern.length]);
    }
    default:
      return new Array(chordCount).fill(4);
  }
}

// ─── Borrowed Chords / Modal Mixture ─────────────────────────

/**
 * Get a borrowed chord from the parallel minor (or major) mode.
 * Common borrowed chords: bVI, bVII, iv (from parallel minor in a major key).
 *
 * @param {string} key - Song key
 * @param {number} degree - Scale degree (1-indexed)
 * @param {string} borrowFrom - 'minor' (from parallel minor) or 'major' (from parallel major)
 * @returns {{ root: string, type: string, notes: string[] }}
 */
export function getBorrowedChord(key, degree, borrowFrom = 'minor') {
  const scale = getScale(key, borrowFrom);
  const root = scale[(degree - 1) % scale.length];
  // Diatonic chord qualities in natural minor: i, ii°, III, iv, v, VI, VII
  const MINOR_CHORD_TYPES = {
    1: 'minor', 2: 'dim', 3: 'major', 4: 'minor',
    5: 'minor', 6: 'major', 7: 'major',
  };
  // Diatonic chord qualities in major: I, ii, iii, IV, V, vi, vii°
  const MAJOR_CHORD_TYPES = {
    1: 'major', 2: 'minor', 3: 'minor', 4: 'major',
    5: 'major', 6: 'minor', 7: 'dim',
  };
  const typeMap = borrowFrom === 'minor' ? MINOR_CHORD_TYPES : MAJOR_CHORD_TYPES;
  const type = typeMap[((degree - 1) % 7) + 1] || 'major';
  return {
    root,
    type,
    notes: getChord(root, type, 3),
    borrowed: true,
  };
}

// ─── Secondary Dominants ─────────────────────────────────────

/**
 * Get the secondary dominant (V/X) of a scale degree.
 * V/vi means "the dominant of the vi chord" — tonicizes that chord momentarily.
 *
 * @param {string} key - Song key
 * @param {number} targetDegree - The scale degree being tonicized (1-indexed)
 * @returns {{ root: string, type: string, notes: string[] }}
 */
export function getSecondaryDominant(key, targetDegree) {
  const scale = getScale(key, 'major');
  const targetRoot = scale[(targetDegree - 1) % scale.length];
  // Secondary dominant is a major chord a perfect 5th above the target
  const targetSemitone = NOTE_MAP[targetRoot];
  const domSemitone = (targetSemitone + 7) % 12;
  const domRoot = NOTE_NAMES[domSemitone];
  return {
    root: domRoot,
    type: 'dom7',
    notes: getChord(domRoot, 'dom7', 3),
    secondaryDominant: true,
    resolvesTo: targetRoot,
  };
}

// ─── Progression Selection ───────────────────────────────────

/**
 * Realize a progression template into actual chords in a key.
 *
 * @param {string} key - Song key
 * @param {Array} degrees - [[degree, chordType], ...]
 * @param {string} mode - Scale mode for root derivation ('major' or 'minor')
 * @returns {Array<{ root: string, type: string, notes: string[] }>}
 */
function realizeProgression(key, degrees, mode = 'major') {
  const scale = getScale(key, mode);
  const chords = [];
  for (let i = 0; i < degrees.length; i++) {
    const [degree, chordType] = degrees[i];
    const root = scale[(degree - 1) % scale.length];
    if (i === 0) {
      // First chord: root position at octave 3
      chords.push({ root, type: chordType, notes: getChord(root, chordType, 3) });
    } else {
      // Subsequent chords: voice-lead from previous
      const prevNotes = chords[i - 1].notes;
      const notes = voiceLead(prevNotes, root, chordType, 3);
      chords.push({ root, type: chordType, notes });
    }
  }
  return chords;
}

/**
 * Select contrasting progressions for each section of a song.
 * Ensures verse and chorus have different emotional character.
 *
 * @param {string} key - Song key
 * @param {string} genre - Genre name
 * @param {string[]} sectionNames - Unique section names in the song
 * @returns {Object} Map of sectionName → { chords, harmonicRhythm, emotion }
 */
export function selectProgressionsForSong(key, genre, sectionNames) {
  const result = {};
  const uniqueSections = [...new Set(sectionNames)];

  // Genre-specific emotion preferences
  const genreEmotions = {
    pop: ['hopeful', 'triumphant', 'bittersweet'],
    edm: ['intense', 'euphoric', 'tense'],
    hiphop: ['reflective', 'powerful', 'dark'],
    trap: ['melancholy', 'powerful', 'dark'],
    lofi: ['reflective', 'bittersweet', 'sophisticated'],
    rock: ['hopeful', 'energetic', 'surprising'],
    house: ['intense', 'euphoric', 'atmospheric'],
    dnb: ['intense', 'euphoric', 'tense'],
    jazz: ['sophisticated', 'bittersweet', 'suspended'],
  };
  const preferredEmotions = genreEmotions[genre] || genreEmotions.pop;

  // Pick verse progression first
  let verseChoice = null;
  if (uniqueSections.includes('verse')) {
    const verseOptions = SECTION_PROGRESSIONS.verse;
    // Prefer genre-aligned emotions
    const preferred = verseOptions.filter(p => preferredEmotions.includes(p.emotion));
    verseChoice = preferred.length > 0
      ? preferred[Math.floor(Math.random() * preferred.length)]
      : verseOptions[Math.floor(Math.random() * verseOptions.length)];
  }

  for (const section of uniqueSections) {
    const sectionDB = SECTION_PROGRESSIONS[section] || SECTION_PROGRESSIONS.verse;
    let choice;

    if (section === 'verse' && verseChoice) {
      choice = verseChoice;
    } else if ((section === 'chorus' || section === 'drop') && verseChoice) {
      // Chorus should contrast verse: different emotion, higher energy
      const options = sectionDB.filter(p =>
        p.emotion !== verseChoice.emotion && p.energy > verseChoice.energy
      );
      choice = options.length > 0
        ? options[Math.floor(Math.random() * options.length)]
        : sectionDB[Math.floor(Math.random() * sectionDB.length)];
    } else {
      choice = sectionDB[Math.floor(Math.random() * sectionDB.length)];
    }

    const chords = realizeProgression(key, choice.degrees, choice.mode || 'major');
    const harmonicRhythm = getHarmonicRhythm(choice.harmonicRhythm, chords.length);

    result[section] = {
      chords,
      harmonicRhythm,
      harmonicRhythmType: choice.harmonicRhythm,
      emotion: choice.emotion,
      name: choice.name,
    };
  }

  return result;
}

/**
 * Optionally inject a borrowed chord or secondary dominant into a progression.
 * Called sparingly (1-2 per song) at climactic moments.
 *
 * @param {Array} chords - Realized chord progression
 * @param {string} key - Song key
 * @param {number} insertAt - Index to replace
 * @param {string} type - 'borrowed' or 'secondary'
 * @returns {Array} Modified progression
 */
export function injectChromaticChord(chords, key, insertAt, type = 'borrowed') {
  const modified = [...chords];
  if (insertAt < 0 || insertAt >= modified.length) return modified;

  if (type === 'borrowed') {
    // bVI chord from parallel minor — common "goosebump" chord
    modified[insertAt] = getBorrowedChord(key, 6, 'minor');
  } else if (type === 'secondary') {
    // V/vi — secondary dominant resolving to the vi chord
    modified[insertAt] = getSecondaryDominant(key, 6);
  }

  return modified;
}

// ─── Shared Chord-Timing Utilities ──────────────────────────

/**
 * Get the chord sounding at a given beat position, using harmonic rhythm.
 * Single source of truth for chord timing across bass, melody, and evaluation.
 *
 * @param {Array} progression - Realized chord progression
 * @param {number} beatIndex - Beat position (0-indexed, wraps around)
 * @param {number[]} harmonicBeats - Beat durations per chord from getHarmonicRhythm()
 * @returns {{ chord: Object, chordIndex: number, beatInChord: number, isChordBoundary: boolean }}
 */
export function getChordAtBeat(progression, beatIndex, harmonicBeats) {
  const totalBeats = harmonicBeats.reduce((a, b) => a + b, 0);
  const cycleBeat = ((beatIndex % totalBeats) + totalBeats) % totalBeats;

  let accumulated = 0;
  for (let ci = 0; ci < progression.length; ci++) {
    const start = accumulated;
    const end = accumulated + harmonicBeats[ci];
    if (cycleBeat >= start && cycleBeat < end) {
      return {
        chord: progression[ci],
        chordIndex: ci,
        beatInChord: cycleBeat - start,
        isChordBoundary: cycleBeat === start,
      };
    }
    accumulated = end;
  }
  // Fallback
  return { chord: progression[0], chordIndex: 0, beatInChord: 0, isChordBoundary: true };
}

/**
 * Get beat positions where chord changes occur.
 *
 * @param {number[]} harmonicBeats - Beat durations per chord
 * @returns {number[]} Array of beat positions where new chords start
 */
export function getChordChangeBeatPositions(harmonicBeats) {
  const positions = [0];
  let beat = 0;
  for (const dur of harmonicBeats) {
    beat += dur;
    positions.push(beat);
  }
  return positions;
}

export { SECTION_PROGRESSIONS };
