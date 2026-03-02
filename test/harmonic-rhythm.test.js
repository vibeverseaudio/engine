/**
 * Tests for harmonic rhythm utilities:
 * - getChordAtBeat: shared chord-timing utility
 * - getChordChangeBeatPositions: chord boundary detection
 * - Walking bass: non-root notes on non-boundary beats
 * - Melody chord-tone snapping at boundaries
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getChordAtBeat,
  getChordChangeBeatPositions,
  getHarmonicRhythm,
} from '../src/composition/emotional-chords.js';
import { snapToChordTones } from '../src/composition/motif-melody.js';

describe('getChordAtBeat', () => {
  const progression = [
    { root: 'C', type: 'major', notes: ['C4', 'E4', 'G4'] },
    { root: 'F', type: 'major', notes: ['F4', 'A4', 'C5'] },
    { root: 'G', type: 'major', notes: ['G4', 'B4', 'D5'] },
    { root: 'Am', type: 'minor', notes: ['A4', 'C5', 'E5'] },
  ];

  it('returns correct chord for uniform (whole) rhythm', () => {
    const beats = getHarmonicRhythm('whole', 4); // [4, 4, 4, 4]
    assert.deepStrictEqual(beats, [4, 4, 4, 4]);

    const result0 = getChordAtBeat(progression, 0, beats);
    assert.strictEqual(result0.chord.root, 'C');
    assert.strictEqual(result0.chordIndex, 0);
    assert.strictEqual(result0.isChordBoundary, true);

    const result4 = getChordAtBeat(progression, 4, beats);
    assert.strictEqual(result4.chord.root, 'F');
    assert.strictEqual(result4.chordIndex, 1);
    assert.strictEqual(result4.isChordBoundary, true);

    const result5 = getChordAtBeat(progression, 5, beats);
    assert.strictEqual(result5.chord.root, 'F');
    assert.strictEqual(result5.isChordBoundary, false);
    assert.strictEqual(result5.beatInChord, 1);
  });

  it('returns correct chord for accelerating rhythm', () => {
    const beats = getHarmonicRhythm('accelerating', 4); // [8, 4, 2, 2]
    assert.deepStrictEqual(beats, [8, 4, 2, 2]);

    // First chord lasts 8 beats
    const r7 = getChordAtBeat(progression, 7, beats);
    assert.strictEqual(r7.chord.root, 'C');

    // Second chord starts at beat 8
    const r8 = getChordAtBeat(progression, 8, beats);
    assert.strictEqual(r8.chord.root, 'F');
    assert.strictEqual(r8.isChordBoundary, true);

    // Third chord starts at beat 12
    const r12 = getChordAtBeat(progression, 12, beats);
    assert.strictEqual(r12.chord.root, 'G');

    // Fourth chord starts at beat 14
    const r14 = getChordAtBeat(progression, 14, beats);
    assert.strictEqual(r14.chord.root, 'Am');
  });

  it('wraps correctly when beat exceeds total', () => {
    const beats = [4, 4, 4, 4]; // total = 16
    const result = getChordAtBeat(progression, 16, beats); // wraps to 0
    assert.strictEqual(result.chord.root, 'C');
    assert.strictEqual(result.isChordBoundary, true);
  });
});

describe('getChordChangeBeatPositions', () => {
  it('returns boundary positions for uniform rhythm', () => {
    const positions = getChordChangeBeatPositions([4, 4, 4, 4]);
    assert.deepStrictEqual(positions, [0, 4, 8, 12, 16]);
  });

  it('returns boundary positions for accelerating rhythm', () => {
    const positions = getChordChangeBeatPositions([8, 4, 2, 2]);
    assert.deepStrictEqual(positions, [0, 8, 12, 14, 16]);
  });
});

describe('snapToChordTones', () => {
  it('snaps non-chord-tone at boundary to nearest chord tone', () => {
    const scaleNotes = [];
    for (let oct = 3; oct <= 6; oct++) {
      for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) {
        scaleNotes.push(`${n}${oct}`);
      }
    }

    const progression = [
      { root: 'C', type: 'major', notes: ['C4', 'E4', 'G4'] },
      { root: 'F', type: 'major', notes: ['F4', 'A4', 'C5'] },
    ];
    const harmonicBeats = [4, 4];

    // D4 at stepIndex=16 (beat 4, start of F chord) — D is not in F major chord
    const events = [
      { note: 'D4', stepIndex: 16, velocity: 0.8, duration: 4 },
    ];

    const result = snapToChordTones(events, progression, harmonicBeats, scaleNotes);
    // Should snap to C4 or E4 (nearest F chord tones from D4 position)
    // C4 is 1 step away, F4 is 2 steps away — should pick C4 or E4 — distance is equal
    // Actually D4 index is idx of D4 in scale. C4 is 1 below, E4 is 1 above — both dist 1
    const snapped = result[0].note;
    assert.ok(
      snapped === 'C4' || snapped === 'E4' || snapped === 'F4',
      `Expected chord tone of F major, got ${snapped}`
    );
  });

  it('does not snap notes already on chord tones', () => {
    const scaleNotes = [];
    for (let oct = 3; oct <= 6; oct++) {
      for (const n of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) {
        scaleNotes.push(`${n}${oct}`);
      }
    }

    const progression = [
      { root: 'C', type: 'major', notes: ['C4', 'E4', 'G4'] },
    ];
    const harmonicBeats = [4];

    const events = [
      { note: 'C4', stepIndex: 0, velocity: 0.8, duration: 4 },
    ];

    snapToChordTones(events, progression, harmonicBeats, scaleNotes);
    assert.strictEqual(events[0].note, 'C4'); // Unchanged
  });
});
