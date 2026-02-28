import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNoteName } from '../src/utils/music-theory.js';

describe('normalizeNoteName', () => {
  it('should convert flats to sharps', () => {
    assert.equal(normalizeNoteName('Bb'), 'A#');
    assert.equal(normalizeNoteName('Db'), 'C#');
    assert.equal(normalizeNoteName('Eb'), 'D#');
    assert.equal(normalizeNoteName('Ab'), 'G#');
    assert.equal(normalizeNoteName('Gb'), 'F#');
  });

  it('should handle special cases', () => {
    assert.equal(normalizeNoteName('Cb'), 'B');
    assert.equal(normalizeNoteName('Fb'), 'E');
  });

  it('should pass through sharps unchanged', () => {
    assert.equal(normalizeNoteName('C#'), 'C#');
    assert.equal(normalizeNoteName('F#'), 'F#');
  });

  it('should pass through natural notes unchanged', () => {
    assert.equal(normalizeNoteName('C'), 'C');
    assert.equal(normalizeNoteName('G'), 'G');
    assert.equal(normalizeNoteName('A'), 'A');
  });

  it('should capitalize lowercase input', () => {
    assert.equal(normalizeNoteName('c'), 'C');
    assert.equal(normalizeNoteName('bb'), 'A#');
  });

  it('should handle null/empty input', () => {
    assert.equal(normalizeNoteName(null), null);
    assert.equal(normalizeNoteName(''), '');
  });
});
