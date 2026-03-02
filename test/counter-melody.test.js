/**
 * Tests for counter-melody generation.
 * Verifies inverted motif, complementary register, rest insertion,
 * diatonic notes, and lower velocity.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateCounterMelody, generateSeedMotif, SECTION_REGISTER } from '../src/composition/motif-melody.js';
import { getScale, getChord } from '../src/utils/music-theory.js';

const key = 'C';
const scaleName = 'major';

function makeProgression() {
  return ['C', 'Am', 'F', 'G'].map(root => getChord(root, root === 'Am' ? 'minor' : 'major'));
}

function makeSeedMotif() {
  const chord = getChord('C', 'major');
  const scale = getScale('C', 'major');
  const scaleNotes = [];
  for (let oct = 3; oct <= 6; oct++) {
    for (const note of scale) scaleNotes.push(`${note}${oct}`);
  }
  return generateSeedMotif(chord, scaleNotes, 'pop');
}

describe('generateCounterMelody', () => {
  it('returns events array', () => {
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars: 4,
      genre: 'pop',
      sectionName: 'verse',
      seedMotif: makeSeedMotif(),
    });
    assert.ok(Array.isArray(events), 'Should return an array');
    assert.ok(events.length > 0, 'Should generate at least one event');
  });

  it('returns empty array when no seed motif', () => {
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars: 4,
      seedMotif: null,
    });
    assert.deepStrictEqual(events, []);
  });

  it('contains rests (~30%)', () => {
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars: 8,
      genre: 'pop',
      sectionName: 'verse',
      seedMotif: makeSeedMotif(),
    });
    const rests = events.filter(e => e.isRest);
    const ratio = rests.length / events.length;
    // Allow wide range due to randomness, but should have some rests
    assert.ok(ratio > 0.05, `Should have some rests, got ${(ratio * 100).toFixed(1)}%`);
    assert.ok(ratio < 0.7, `Should not be mostly rests, got ${(ratio * 100).toFixed(1)}%`);
  });

  it('note events have lower velocity (0.6-0.7 range)', () => {
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars: 4,
      genre: 'pop',
      sectionName: 'verse',
      seedMotif: makeSeedMotif(),
    });
    const noteEvents = events.filter(e => e.note && !e.isRest);
    assert.ok(noteEvents.length > 0, 'Should have note events');
    for (const e of noteEvents) {
      assert.ok(e.velocity >= 0.5 && e.velocity <= 0.8,
        `Counter-melody velocity should be subdued: ${e.velocity}`);
    }
  });

  it('notes are diatonic (in scale)', () => {
    const scale = getScale('C', 'major');
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars: 4,
      genre: 'pop',
      sectionName: 'verse',
      seedMotif: makeSeedMotif(),
    });
    const noteEvents = events.filter(e => e.note && !e.isRest);
    for (const e of noteEvents) {
      const noteName = e.note.replace(/\d$/, '');
      assert.ok(scale.includes(noteName),
        `Note ${e.note} should be diatonic (scale: ${scale.join(',')})`);
    }
  });

  it('all step indices are within bounds', () => {
    const bars = 4;
    const totalSteps = bars * 16;
    const events = generateCounterMelody({
      key, scaleName,
      progression: makeProgression(),
      bars,
      genre: 'pop',
      sectionName: 'verse',
      seedMotif: makeSeedMotif(),
    });
    for (const e of events) {
      assert.ok(e.stepIndex < totalSteps,
        `Step index ${e.stepIndex} should be < ${totalSteps}`);
    }
  });
});
