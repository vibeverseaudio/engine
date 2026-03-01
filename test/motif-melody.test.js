import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSeedMotif,
  transposeMotif,
  invertMotif,
  fragmentMotif,
  extendMotif,
  rhythmDisplaceMotif,
  sequenceMotif,
  insertBreathing,
  generateMotifMelody,
  GENRE_MOTIF_CONFIG,
  SECTION_REGISTER,
  PHRASE_TEMPLATES,
} from '../src/composition/motif-melody.js';
import { getScale, getChord } from '../src/utils/music-theory.js';

// ─── Seed Motif Generation ───────────────────────────────────

describe('generateSeedMotif', () => {
  const scale = getScale('C', 'major');
  const chord = getChord('C', 'major', 3);

  it('returns motif with intervals, rhythm, and length', () => {
    const motif = generateSeedMotif(chord, scale, 'pop');
    assert.ok(Array.isArray(motif.intervals));
    assert.ok(Array.isArray(motif.rhythm));
    assert.ok(typeof motif.length === 'number');
    assert.equal(motif.intervals.length, motif.length);
    assert.equal(motif.rhythm.length, motif.length);
  });

  it('motif length matches genre config', () => {
    for (const genre of ['pop', 'edm', 'lofi', 'jazz']) {
      const motif = generateSeedMotif(chord, scale, genre);
      const config = GENRE_MOTIF_CONFIG[genre];
      const [min, max] = config.motifLength;
      assert.ok(motif.length >= min && motif.length <= max,
        `${genre} motif length ${motif.length} not in [${min}, ${max}]`);
    }
  });

  it('intervals are numbers', () => {
    const motif = generateSeedMotif(chord, scale, 'pop');
    for (const interval of motif.intervals) {
      assert.ok(typeof interval === 'number', `interval ${interval} not a number`);
      assert.ok(!isNaN(interval), `interval is NaN`);
    }
  });

  it('rhythm values are positive numbers', () => {
    const motif = generateSeedMotif(chord, scale, 'rock');
    for (const dur of motif.rhythm) {
      assert.ok(typeof dur === 'number' && dur > 0, `rhythm ${dur} invalid`);
    }
  });

  it('works for all 9 genres', () => {
    const genres = Object.keys(GENRE_MOTIF_CONFIG);
    for (const genre of genres) {
      const motif = generateSeedMotif(chord, scale, genre);
      assert.ok(motif.length >= 2, `${genre} motif too short`);
    }
  });
});

// ─── Motif Development Functions ─────────────────────────────

describe('transposeMotif', () => {
  it('shifts first interval (start note) by given amount', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const transposed = transposeMotif(motif, 3);
    // Only the first interval (start note) is shifted
    assert.deepEqual(transposed.intervals, [3, 2, 4]);
  });

  it('preserves rhythm', () => {
    const motif = { intervals: [0, 1], rhythm: [4, 2], length: 2 };
    const transposed = transposeMotif(motif, 2);
    assert.deepEqual(transposed.rhythm, [4, 2]);
  });
});

describe('invertMotif', () => {
  it('negates all intervals (flips contour)', () => {
    const motif = { intervals: [1, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const inverted = invertMotif(motif);
    assert.deepEqual(inverted.intervals, [-1, -2, -4]);
  });

  it('preserves rhythm', () => {
    const motif = { intervals: [0, 3, 1], rhythm: [2, 4, 2], length: 3 };
    const inverted = invertMotif(motif);
    assert.deepEqual(inverted.rhythm, [2, 4, 2]);
  });

  it('double inversion returns original', () => {
    const motif = { intervals: [1, -3, 5], rhythm: [2, 2, 2], length: 3 };
    const doubleInverted = invertMotif(invertMotif(motif));
    assert.deepEqual(doubleInverted.intervals, motif.intervals);
  });
});

describe('fragmentMotif', () => {
  it('keeps first N notes', () => {
    const motif = { intervals: [0, 2, 4, 5, 7], rhythm: [2, 2, 2, 2, 2], length: 5 };
    const frag = fragmentMotif(motif, 3);
    assert.equal(frag.length, 3);
    assert.deepEqual(frag.intervals, [0, 2, 4]);
    assert.deepEqual(frag.rhythm, [2, 2, 2]);
  });

  it('defaults to 3 notes', () => {
    const motif = { intervals: [0, 1, 2, 3, 4], rhythm: [1, 1, 1, 1, 1], length: 5 };
    const frag = fragmentMotif(motif);
    assert.equal(frag.length, 3);
  });
});

describe('extendMotif', () => {
  it('adds resolving tail notes', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const extended = extendMotif(motif, 3);
    assert.equal(extended.length, 6);
    assert.ok(extended.intervals.length > motif.intervals.length);
  });

  it('extended part has negative intervals (descending)', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const extended = extendMotif(motif, 4);
    const tail = extended.intervals.slice(3);
    for (const iv of tail) {
      assert.ok(iv < 0, `tail interval ${iv} should be negative (descending)`);
    }
  });
});

describe('rhythmDisplaceMotif', () => {
  it('preserves intervals but changes rhythm', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const displaced = rhythmDisplaceMotif(motif, 1);
    assert.deepEqual(displaced.intervals, motif.intervals);
    // Rhythm should be different
    const allSame = displaced.rhythm.every((v, i) => v === motif.rhythm[i]);
    assert.ok(!allSame, 'rhythm should be displaced');
  });
});

describe('sequenceMotif', () => {
  it('shifts first interval up by stepUp', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    const seq = sequenceMotif(motif, 2);
    assert.equal(seq.length, 3);
    assert.deepEqual(seq.intervals, [2, 2, 4]); // first interval shifted by 2
  });

  it('preserves rhythm', () => {
    const motif = { intervals: [0, 1, 3], rhythm: [4, 2, 2], length: 3 };
    const seq = sequenceMotif(motif, 1);
    assert.deepEqual(seq.rhythm, [4, 2, 2]);
  });

  it('does not mutate original', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    sequenceMotif(motif, 3);
    assert.deepEqual(motif.intervals, [0, 2, 4]);
  });
});

// ─── Breathing ───────────────────────────────────────────────

describe('insertBreathing', () => {
  it('inserts rest events', () => {
    // Create continuous events with no rests
    const events = Array.from({ length: 16 }, (_, i) => ({
      note: 'C5',
      stepIndex: i * 2,
      velocity: 0.7,
      duration: 2,
    }));
    const breathed = insertBreathing(events);
    const rests = breathed.filter(e => e.isRest);
    assert.ok(rests.length > 0, 'should insert at least one rest');
  });

  it('preserves non-rest events', () => {
    const events = [
      { note: 'C5', stepIndex: 0, velocity: 0.8, duration: 2 },
      { note: 'D5', stepIndex: 4, velocity: 0.7, duration: 2 },
      { note: 'E5', stepIndex: 16, velocity: 0.9, duration: 4 },
    ];
    const breathed = insertBreathing(events);
    const notes = breathed.filter(e => !e.isRest);
    assert.ok(notes.length >= 2, 'should preserve original events');
  });
});

// ─── Full Melody Generation ──────────────────────────────────

describe('generateMotifMelody', () => {
  const progression = [
    { root: 'C', type: 'major', notes: ['C3', 'E3', 'G3'] },
    { root: 'G', type: 'major', notes: ['G3', 'B3', 'D4'] },
    { root: 'A', type: 'minor', notes: ['A3', 'C4', 'E4'] },
    { root: 'F', type: 'major', notes: ['F3', 'A3', 'C4'] },
  ];

  it('returns array of events', () => {
    const events = generateMotifMelody({
      key: 'C', scaleName: 'major', progression, bars: 4,
      genre: 'pop', sectionName: 'chorus',
    });
    assert.ok(Array.isArray(events));
    assert.ok(events.length > 0);
  });

  it('events have required fields', () => {
    const events = generateMotifMelody({
      key: 'C', scaleName: 'major', progression, bars: 4,
      genre: 'pop', sectionName: 'verse',
    });
    for (const e of events) {
      assert.ok(typeof e.stepIndex === 'number', 'missing stepIndex');
      assert.ok(typeof e.velocity === 'number', 'missing velocity');
      assert.ok(typeof e.duration === 'number', 'missing duration');
      if (!e.isRest) {
        assert.ok(typeof e.note === 'string', `invalid note: ${e.note}`);
        assert.match(e.note, /^[A-G][#b]?\d$/, `note format invalid: ${e.note}`);
      }
    }
  });

  it('generates melodies for all genres', () => {
    const genres = Object.keys(GENRE_MOTIF_CONFIG);
    for (const genre of genres) {
      const events = generateMotifMelody({
        key: 'C', scaleName: 'major', progression, bars: 4,
        genre, sectionName: 'chorus',
      });
      assert.ok(events.length > 0, `${genre} generated no events`);
    }
  });

  it('chorus register is higher than verse', () => {
    const verseEvents = generateMotifMelody({
      key: 'C', scaleName: 'major', progression, bars: 8,
      genre: 'pop', sectionName: 'verse',
    });
    const chorusEvents = generateMotifMelody({
      key: 'C', scaleName: 'major', progression, bars: 8,
      genre: 'pop', sectionName: 'chorus',
    });

    const avgOctave = (evts) => {
      const notes = evts.filter(e => !e.isRest && e.note);
      if (notes.length === 0) return 0;
      return notes.reduce((sum, e) => sum + parseInt(e.note.slice(-1)), 0) / notes.length;
    };

    assert.ok(avgOctave(chorusEvents) > avgOctave(verseEvents),
      'chorus should be in higher register than verse');
  });

  it('includes breathing rests', () => {
    const events = generateMotifMelody({
      key: 'C', scaleName: 'major', progression, bars: 8,
      genre: 'pop', sectionName: 'chorus',
    });
    const rests = events.filter(e => e.isRest);
    assert.ok(rests.length > 0, 'should have breathing rests');
  });

  it('no NaN in stepIndex or velocity', () => {
    const events = generateMotifMelody({
      key: 'A', scaleName: 'minor', progression, bars: 8,
      genre: 'edm', sectionName: 'drop',
    });
    for (const e of events) {
      assert.ok(!isNaN(e.stepIndex), `NaN stepIndex`);
      assert.ok(!isNaN(e.velocity), `NaN velocity`);
      assert.ok(!isNaN(e.duration), `NaN duration`);
    }
  });
});

// ─── Constants ───────────────────────────────────────────────

describe('GENRE_MOTIF_CONFIG', () => {
  it('covers all 9 genres', () => {
    const genres = ['pop', 'edm', 'hiphop', 'trap', 'lofi', 'rock', 'house', 'dnb', 'jazz'];
    for (const genre of genres) {
      assert.ok(GENRE_MOTIF_CONFIG[genre], `missing config for ${genre}`);
      assert.ok(Array.isArray(GENRE_MOTIF_CONFIG[genre].motifLength));
      assert.ok(typeof GENRE_MOTIF_CONFIG[genre].leapChance === 'number');
    }
  });
});

describe('SECTION_REGISTER', () => {
  it('chorus offset is higher than verse', () => {
    assert.ok(SECTION_REGISTER.chorus > SECTION_REGISTER.verse,
      'chorus register should be above verse');
  });

  it('covers standard sections', () => {
    const sections = ['intro', 'verse', 'chorus', 'bridge', 'outro'];
    for (const s of sections) {
      assert.ok(typeof SECTION_REGISTER[s] === 'number', `missing register for ${s}`);
    }
  });
});

describe('PHRASE_TEMPLATES', () => {
  it('has 5 templates', () => {
    const names = ['questionAnswer', 'callResponse', 'buildClimax', 'developingVariation', 'sequence'];
    for (const name of names) {
      assert.ok(typeof PHRASE_TEMPLATES[name] === 'function', `missing template: ${name}`);
    }
  });

  it('templates return arrays of motif statements', () => {
    const motif = { intervals: [0, 2, 4], rhythm: [2, 2, 2], length: 3 };
    for (const [name, fn] of Object.entries(PHRASE_TEMPLATES)) {
      const result = fn(motif);
      assert.ok(Array.isArray(result), `${name} should return array`);
      assert.ok(result.length > 0, `${name} should return non-empty`);
      for (const stmt of result) {
        assert.ok('motif' in stmt, `${name} statement missing motif`);
        assert.ok('restAfter' in stmt, `${name} statement missing restAfter`);
      }
    }
  });
});
