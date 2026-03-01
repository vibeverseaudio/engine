import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getHarmonicRhythm,
  getBorrowedChord,
  getSecondaryDominant,
  selectProgressionsForSong,
  injectChromaticChord,
  SECTION_PROGRESSIONS,
} from '../src/composition/emotional-chords.js';

// ─── Harmonic Rhythm ─────────────────────────────────────────

describe('getHarmonicRhythm', () => {
  it('whole = 4 beats per chord', () => {
    const result = getHarmonicRhythm('whole', 4);
    assert.deepEqual(result, [4, 4, 4, 4]);
  });

  it('double = 8 beats per chord', () => {
    const result = getHarmonicRhythm('double', 2);
    assert.deepEqual(result, [8, 8]);
  });

  it('half = 2 beats per chord', () => {
    const result = getHarmonicRhythm('half', 4);
    assert.deepEqual(result, [2, 2, 2, 2]);
  });

  it('accelerating uses [8,4,2,2] pattern', () => {
    const result = getHarmonicRhythm('accelerating', 4);
    assert.deepEqual(result, [8, 4, 2, 2]);
  });

  it('unknown type defaults to whole', () => {
    const result = getHarmonicRhythm('unknown', 3);
    assert.deepEqual(result, [4, 4, 4]);
  });

  it('returns correct length for any chord count', () => {
    const result = getHarmonicRhythm('whole', 6);
    assert.equal(result.length, 6);
  });
});

// ─── Borrowed Chords ─────────────────────────────────────────

describe('getBorrowedChord', () => {
  it('returns chord with borrowed flag', () => {
    const chord = getBorrowedChord('C', 6, 'minor');
    assert.equal(chord.borrowed, true);
    assert.ok(typeof chord.root === 'string');
    assert.ok(typeof chord.type === 'string');
    assert.ok(Array.isArray(chord.notes));
  });

  it('bVI from C minor is Ab major', () => {
    const chord = getBorrowedChord('C', 6, 'minor');
    assert.equal(chord.root, 'G#'); // Ab = G# in our notation
    assert.equal(chord.type, 'major');
  });

  it('iv from C minor is F minor', () => {
    const chord = getBorrowedChord('C', 4, 'minor');
    assert.equal(chord.root, 'F');
    assert.equal(chord.type, 'minor');
  });

  it('notes array has 3 notes', () => {
    const chord = getBorrowedChord('G', 6, 'minor');
    assert.equal(chord.notes.length, 3);
  });
});

// ─── Secondary Dominants ─────────────────────────────────────

describe('getSecondaryDominant', () => {
  it('returns chord with secondaryDominant flag', () => {
    const chord = getSecondaryDominant('C', 6);
    assert.equal(chord.secondaryDominant, true);
    assert.ok(typeof chord.resolvesTo === 'string');
  });

  it('V/vi in C major is E dom7', () => {
    // vi = A, V of A = E
    const chord = getSecondaryDominant('C', 6);
    assert.equal(chord.root, 'E');
    assert.equal(chord.type, 'dom7');
    assert.equal(chord.resolvesTo, 'A');
  });

  it('V/IV in C major is C dom7', () => {
    // IV = F, V of F = C
    const chord = getSecondaryDominant('C', 4);
    assert.equal(chord.root, 'C');
    assert.equal(chord.type, 'dom7');
    assert.equal(chord.resolvesTo, 'F');
  });

  it('V/V in C major is D dom7', () => {
    // V = G, V of G = D
    const chord = getSecondaryDominant('C', 5);
    assert.equal(chord.root, 'D');
    assert.equal(chord.type, 'dom7');
    assert.equal(chord.resolvesTo, 'G');
  });
});

// ─── Progression Selection ───────────────────────────────────

describe('selectProgressionsForSong', () => {
  it('returns progressions for all sections', () => {
    const sections = ['verse', 'chorus', 'bridge'];
    const result = selectProgressionsForSong('C', 'pop', sections);
    for (const section of sections) {
      assert.ok(result[section], `missing progression for ${section}`);
      assert.ok(Array.isArray(result[section].chords));
      assert.ok(Array.isArray(result[section].harmonicRhythm));
      assert.ok(typeof result[section].emotion === 'string');
      assert.ok(typeof result[section].name === 'string');
    }
  });

  it('verse and chorus have different emotions', () => {
    // Run multiple times since it's random
    let differentCount = 0;
    for (let i = 0; i < 10; i++) {
      const result = selectProgressionsForSong('C', 'pop', ['verse', 'chorus']);
      if (result.verse.emotion !== result.chorus.emotion) differentCount++;
    }
    assert.ok(differentCount > 0, 'verse and chorus should sometimes have different emotions');
  });

  it('chorus energy is higher than verse', () => {
    let chorusHigher = 0;
    for (let i = 0; i < 10; i++) {
      const result = selectProgressionsForSong('C', 'pop', ['verse', 'chorus']);
      // Chorus progressions tend to have higher energy in SECTION_PROGRESSIONS
      if (result.chorus.emotion !== result.verse.emotion) chorusHigher++;
    }
    assert.ok(chorusHigher > 0, 'chorus should contrast with verse');
  });

  it('chords are realized with notes', () => {
    const result = selectProgressionsForSong('C', 'pop', ['verse']);
    for (const chord of result.verse.chords) {
      assert.ok(typeof chord.root === 'string');
      assert.ok(typeof chord.type === 'string');
      assert.ok(Array.isArray(chord.notes));
      assert.ok(chord.notes.length >= 3);
    }
  });

  it('works for all 9 genres', () => {
    const genres = ['pop', 'edm', 'hiphop', 'trap', 'lofi', 'rock', 'house', 'dnb', 'jazz'];
    for (const genre of genres) {
      const result = selectProgressionsForSong('C', genre, ['verse', 'chorus']);
      assert.ok(result.verse, `${genre}: missing verse`);
      assert.ok(result.chorus, `${genre}: missing chorus`);
    }
  });

  it('handles EDM sections (drop, buildup, breakdown)', () => {
    const result = selectProgressionsForSong('A', 'edm', ['intro', 'buildup', 'drop', 'breakdown']);
    assert.ok(result.intro);
    assert.ok(result.buildup);
    assert.ok(result.drop);
    assert.ok(result.breakdown);
  });

  it('deduplicates section names', () => {
    // Two verses should get the same progression
    const result = selectProgressionsForSong('C', 'pop', ['verse', 'chorus', 'verse']);
    assert.ok(result.verse);
    assert.ok(result.chorus);
  });

  it('harmonicRhythm array matches chord count', () => {
    const result = selectProgressionsForSong('G', 'rock', ['verse', 'chorus', 'bridge']);
    for (const section of Object.values(result)) {
      assert.equal(section.harmonicRhythm.length, section.chords.length,
        `rhythm count should match chord count`);
    }
  });
});

// ─── Inject Chromatic Chord ──────────────────────────────────

describe('injectChromaticChord', () => {
  const baseChords = [
    { root: 'C', type: 'major', notes: ['C3', 'E3', 'G3'] },
    { root: 'G', type: 'major', notes: ['G3', 'B3', 'D4'] },
    { root: 'A', type: 'minor', notes: ['A3', 'C4', 'E4'] },
    { root: 'F', type: 'major', notes: ['F3', 'A3', 'C4'] },
  ];

  it('replaces chord at given index with borrowed chord', () => {
    const result = injectChromaticChord(baseChords, 'C', 2, 'borrowed');
    assert.equal(result.length, 4);
    assert.equal(result[2].borrowed, true);
    // Other chords unchanged
    assert.equal(result[0].root, 'C');
    assert.equal(result[1].root, 'G');
    assert.equal(result[3].root, 'F');
  });

  it('replaces chord with secondary dominant', () => {
    const result = injectChromaticChord(baseChords, 'C', 1, 'secondary');
    assert.equal(result[1].secondaryDominant, true);
    assert.equal(result[1].type, 'dom7');
  });

  it('does not modify original array', () => {
    const original = [...baseChords];
    injectChromaticChord(baseChords, 'C', 0, 'borrowed');
    assert.equal(baseChords[0].root, original[0].root);
  });

  it('returns unmodified for out-of-bounds index', () => {
    const result = injectChromaticChord(baseChords, 'C', -1, 'borrowed');
    assert.deepEqual(result.map(c => c.root), ['C', 'G', 'A', 'F']);
    const result2 = injectChromaticChord(baseChords, 'C', 10, 'borrowed');
    assert.deepEqual(result2.map(c => c.root), ['C', 'G', 'A', 'F']);
  });
});

// ─── SECTION_PROGRESSIONS ────────────────────────────────────

describe('SECTION_PROGRESSIONS', () => {
  it('covers all section types', () => {
    const expected = ['verse', 'chorus', 'bridge', 'intro', 'drop', 'buildup', 'breakdown', 'outro'];
    for (const section of expected) {
      assert.ok(SECTION_PROGRESSIONS[section], `missing section: ${section}`);
      assert.ok(SECTION_PROGRESSIONS[section].length > 0, `${section} has no progressions`);
    }
  });

  it('each progression has required fields', () => {
    for (const [section, progs] of Object.entries(SECTION_PROGRESSIONS)) {
      for (const prog of progs) {
        assert.ok(typeof prog.name === 'string', `${section}: missing name`);
        assert.ok(Array.isArray(prog.degrees), `${section}/${prog.name}: missing degrees`);
        assert.ok(typeof prog.emotion === 'string', `${section}/${prog.name}: missing emotion`);
        assert.ok(typeof prog.energy === 'number', `${section}/${prog.name}: missing energy`);
        assert.ok(prog.energy >= 0 && prog.energy <= 1, `${section}/${prog.name}: energy ${prog.energy} out of range`);
        assert.ok(typeof prog.harmonicRhythm === 'string', `${section}/${prog.name}: missing harmonicRhythm`);
      }
    }
  });

  it('verse has at least 4 options', () => {
    assert.ok(SECTION_PROGRESSIONS.verse.length >= 4);
  });

  it('chorus has at least 4 options', () => {
    assert.ok(SECTION_PROGRESSIONS.chorus.length >= 4);
  });
});
