/**
 * Tests for genre-aware velocity curves and dynamic swells.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyVelocityCurve, dynamicSwell, HUMANIZE_PRESETS } from '../src/composition/humanize.js';

describe('applyVelocityCurve', () => {
  it('lofi curve reduces loud notes (concave)', () => {
    const loud = applyVelocityCurve(0.9, 'lofi');
    // Concave curve: v^1.5 for 0.9 ≈ 0.854
    assert.ok(loud < 0.9, `Lofi should soften loud notes: ${loud}`);
    assert.ok(loud > 0.5, `Should not crush too much: ${loud}`);
  });

  it('edm curve compresses upward (punchy floor)', () => {
    const soft = applyVelocityCurve(0.4, 'edm');
    // EDM has a hard floor: values above 0.3 get pushed up
    assert.ok(soft > 0.4, `EDM should push soft notes up: ${soft}`);

    const loud = applyVelocityCurve(0.9, 'edm');
    assert.ok(loud > 0.8, `EDM loud should stay loud: ${loud}`);
  });

  it('jazz curve is linear (full range preserved)', () => {
    const test = 0.6;
    const result = applyVelocityCurve(test, 'jazz');
    assert.ok(Math.abs(result - test) < 0.01, `Jazz should be linear: ${result}`);
  });

  it('trap has per-instrument behavior', () => {
    const kickVel = applyVelocityCurve(0.5, 'trap', 'kick');
    assert.ok(kickVel >= 0.75, `Trap kick should be hard: ${kickVel}`);

    const hihatVel = applyVelocityCurve(0.5, 'trap', 'hihat');
    assert.ok(hihatVel < kickVel, `Trap hihat should be softer than kick: ${hihatVel}`);
  });

  it('hiphop per-instrument: kick hard, hihat medium', () => {
    const kick = applyVelocityCurve(0.5, 'hiphop', 'kick');
    const hihat = applyVelocityCurve(0.5, 'hiphop', 'hihat');
    assert.ok(kick >= 0.7, `Hiphop kick should be hard: ${kick}`);
    assert.ok(hihat < kick, `Hiphop hihat softer: ${hihat}`);
  });

  it('clamps output to 0-1 range', () => {
    const result = applyVelocityCurve(1.5, 'edm');
    assert.ok(result <= 1.0, `Should clamp to 1.0: ${result}`);
    const result2 = applyVelocityCurve(-0.5, 'lofi');
    assert.ok(result2 >= 0, `Should clamp to 0: ${result2}`);
  });
});

describe('dynamicSwell', () => {
  it('verse has gentle rise from 0.8 to 1.0', () => {
    const start = dynamicSwell('verse', 0);
    const end = dynamicSwell('verse', 1);
    assert.ok(Math.abs(start - 0.8) < 0.01, `Verse start: ${start}`);
    assert.ok(Math.abs(end - 1.0) < 0.01, `Verse end: ${end}`);
  });

  it('buildup has dramatic ramp from 0.4 to 1.2', () => {
    const start = dynamicSwell('buildup', 0);
    const end = dynamicSwell('buildup', 1);
    assert.ok(Math.abs(start - 0.4) < 0.01, `Buildup start: ${start}`);
    assert.ok(Math.abs(end - 1.2) < 0.01, `Buildup end: ${end}`);
  });

  it('breakdown is steady low', () => {
    const mid = dynamicSwell('breakdown', 0.5);
    assert.ok(Math.abs(mid - 0.5) < 0.01, `Breakdown should be steady: ${mid}`);
  });

  it('outro fades out', () => {
    const start = dynamicSwell('outro', 0);
    const end = dynamicSwell('outro', 1);
    assert.ok(start > end, `Outro should fade: ${start} → ${end}`);
  });
});

describe('ghost notes enabled in presets', () => {
  it('lofi has ghost notes enabled', () => {
    assert.ok(HUMANIZE_PRESETS.lofi.ghostNoteChance > 0, 'Lofi should have ghost notes');
  });

  it('jazz has ghost notes enabled', () => {
    assert.ok(HUMANIZE_PRESETS.jazz.ghostNoteChance > 0, 'Jazz should have ghost notes');
  });

  it('trap has ghost notes enabled', () => {
    assert.ok(HUMANIZE_PRESETS.trap.ghostNoteChance > 0, 'Trap should have ghost notes');
  });

  it('rock has ghost notes enabled', () => {
    assert.ok(HUMANIZE_PRESETS.rock.ghostNoteChance > 0, 'Rock should have ghost notes');
  });
});
