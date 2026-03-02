/**
 * Voice leading tests — validates chord inversions, voice leading optimization,
 * and smooth progression realization.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  noteToMidi, midiToNote, getChord, getChordInversion, voiceLead,
} from '../src/utils/music-theory.js';
import { selectProgressionsForSong } from '../src/composition/emotional-chords.js';

describe('midiToNote', () => {
  it('converts middle C (60) to C4', () => {
    assert.equal(midiToNote(60), 'C4');
  });

  it('converts A4 (69) to A4', () => {
    assert.equal(midiToNote(69), 'A4');
  });

  it('round-trips with noteToMidi', () => {
    const notes = ['C3', 'D#4', 'F#5', 'A2', 'G#6', 'B1'];
    for (const note of notes) {
      assert.equal(midiToNote(noteToMidi(note)), note, `round-trip failed for ${note}`);
    }
  });
});

describe('getChordInversion', () => {
  it('inversion 0 returns root position', () => {
    const notes = getChordInversion('C', 'major', 3, 0);
    assert.deepStrictEqual(notes, ['C3', 'E3', 'G3']);
  });

  it('first inversion shifts root up an octave', () => {
    const notes = getChordInversion('C', 'major', 3, 1);
    assert.deepStrictEqual(notes, ['E3', 'G3', 'C4']);
  });

  it('second inversion shifts root and third up', () => {
    const notes = getChordInversion('C', 'major', 3, 2);
    assert.deepStrictEqual(notes, ['G3', 'C4', 'E4']);
  });

  it('works with 7th chords (4 notes)', () => {
    const root = getChordInversion('C', 'dom7', 3, 0);
    assert.equal(root.length, 4);
    const first = getChordInversion('C', 'dom7', 3, 1);
    assert.equal(first.length, 4);
    // First note should be higher than root position's first note
    assert.ok(noteToMidi(first[0]) > noteToMidi(root[0]),
      'first inversion bass should be higher than root position bass');
  });

  it('inversion clamped to chord size - 1', () => {
    // Requesting inversion 5 on a triad should clamp to 2
    const notes = getChordInversion('C', 'major', 3, 5);
    assert.equal(notes.length, 3);
  });
});

describe('voiceLead', () => {
  it('C major to F major prefers smooth voice motion', () => {
    const cMaj = getChord('C', 'major', 3); // C3 E3 G3
    const result = voiceLead(cMaj, 'F', 'major', 3);
    // F major root position: F3 A3 C4 — voice leading should pick inversion with less movement
    const resultMidi = result.map(n => noteToMidi(n));
    const cMidi = cMaj.map(n => noteToMidi(n));

    // Total movement should be less than root position F major
    const rootFMidi = getChord('F', 'major', 3).map(n => noteToMidi(n));
    const rootCost = cMidi.reduce((sum, m, i) => sum + Math.abs(m - rootFMidi[i]), 0);
    const vlCost = cMidi.reduce((sum, m, i) => sum + Math.abs(m - resultMidi[i]), 0);
    assert.ok(vlCost <= rootCost,
      `voice-led cost (${vlCost}) should be <= root position cost (${rootCost})`);
  });

  it('C major to G major prefers smooth voice motion', () => {
    const cMaj = getChord('C', 'major', 3);
    const result = voiceLead(cMaj, 'G', 'major', 3);
    const resultMidi = result.map(n => noteToMidi(n));
    const cMidi = cMaj.map(n => noteToMidi(n));

    // Voice-led should have reasonable total movement (< 24 semitones total for 3 voices)
    const totalMovement = cMidi.reduce((sum, m, i) => sum + Math.abs(m - resultMidi[i]), 0);
    assert.ok(totalMovement < 24, `total movement ${totalMovement} should be < 24 semitones`);
  });

  it('same chord returns same notes', () => {
    const cMaj = getChord('C', 'major', 3);
    const result = voiceLead(cMaj, 'C', 'major', 3);
    // Root position C major voice-led to C major should stay root position (zero movement)
    assert.deepStrictEqual(result, cMaj);
  });

  it('handles 7th chord to triad transition', () => {
    const cMaj7 = getChord('C', 'major7', 3);
    const result = voiceLead(cMaj7, 'F', 'major', 3);
    assert.equal(result.length, 3, 'result should be a triad');
    // Should not throw
  });
});

describe('realizeProgression voice leading', () => {
  it('consecutive chords have smaller total movement than all-root-position', () => {
    // Generate a pop progression in C which has 4 chords
    const result = selectProgressionsForSong('C', 'pop', ['verse']);
    const chords = result.verse.chords;

    if (chords.length < 2) return; // skip if progression is too short

    // Calculate total movement in voice-led progression
    let vlMovement = 0;
    for (let i = 1; i < chords.length; i++) {
      const prevMidi = chords[i - 1].notes.map(n => noteToMidi(n));
      const currMidi = chords[i].notes.map(n => noteToMidi(n));
      const len = Math.min(prevMidi.length, currMidi.length);
      for (let j = 0; j < len; j++) {
        vlMovement += Math.abs(prevMidi[j] - currMidi[j]);
      }
    }

    // Calculate total movement if all were root position
    let rootMovement = 0;
    const rootChords = chords.map(c => getChord(c.root, c.type, 3));
    for (let i = 1; i < rootChords.length; i++) {
      const prevMidi = rootChords[i - 1].map(n => noteToMidi(n));
      const currMidi = rootChords[i].map(n => noteToMidi(n));
      const len = Math.min(prevMidi.length, currMidi.length);
      for (let j = 0; j < len; j++) {
        rootMovement += Math.abs(prevMidi[j] - currMidi[j]);
      }
    }

    assert.ok(vlMovement <= rootMovement,
      `voice-led movement (${vlMovement}) should be <= root-position movement (${rootMovement})`);
  });

  it('first chord is always root position', () => {
    const result = selectProgressionsForSong('C', 'pop', ['chorus']);
    const firstChord = result.chorus.chords[0];
    const rootPosition = getChord(firstChord.root, firstChord.type, 3);
    assert.deepStrictEqual(firstChord.notes, rootPosition,
      'first chord should be root position');
  });
});
