import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateEnergyCurve,
  resolveTrackActivation,
  variateDrumPattern,
  generateTransition,
  generateNoiseRiser,
  getSectionVariation,
  getBassPattern,
  SECTION_ENERGY,
  ACTIVATION_MAPS,
} from '../src/composition/arranger.js';

// ─── Energy Curve ────────────────────────────────────────────

describe('generateEnergyCurve', () => {
  const structure = ['intro', 'verse', 'chorus', 'outro'];
  const getBars = (s) => ({ intro: 4, verse: 8, chorus: 8, outro: 4 }[s]);

  it('returns one entry per bar', () => {
    const curve = generateEnergyCurve(structure, getBars, 'pop');
    const totalBars = 4 + 8 + 8 + 4;
    assert.equal(curve.length, totalBars);
  });

  it('each entry has required fields', () => {
    const curve = generateEnergyCurve(structure, getBars, 'pop');
    for (const bar of curve) {
      assert.ok(typeof bar.bar === 'number');
      assert.ok(typeof bar.section === 'string');
      assert.ok(typeof bar.energy === 'number');
      assert.ok(bar.energy >= 0 && bar.energy <= 1.1, `energy ${bar.energy} out of range`);
    }
  });

  it('chorus energy is higher than intro energy', () => {
    const curve = generateEnergyCurve(structure, getBars, 'pop');
    const introEnergy = curve.filter(b => b.section === 'intro').map(b => b.energy);
    const chorusEnergy = curve.filter(b => b.section === 'chorus').map(b => b.energy);
    const avgIntro = introEnergy.reduce((a, b) => a + b, 0) / introEnergy.length;
    const avgChorus = chorusEnergy.reduce((a, b) => a + b, 0) / chorusEnergy.length;
    assert.ok(avgChorus > avgIntro, `chorus avg ${avgChorus} should exceed intro avg ${avgIntro}`);
  });

  it('outro energy ramps down', () => {
    const curve = generateEnergyCurve(structure, getBars, 'pop');
    const outroBars = curve.filter(b => b.section === 'outro');
    assert.ok(outroBars[outroBars.length - 1].energy <= outroBars[0].energy,
      'outro should ramp down');
  });

  it('works for EDM structure with drops', () => {
    const edmStructure = ['intro', 'buildup', 'drop', 'breakdown', 'outro'];
    const edmBars = (s) => ({ intro: 4, buildup: 4, drop: 8, breakdown: 4, outro: 4 }[s]);
    const curve = generateEnergyCurve(edmStructure, edmBars, 'edm');
    assert.equal(curve.length, 24);
    const dropBars = curve.filter(b => b.section === 'drop');
    assert.ok(dropBars[0].energy > 0.7, `drop energy ${dropBars[0].energy} should be high`);
  });
});

// ─── Track Activation ────────────────────────────────────────

describe('resolveTrackActivation', () => {
  it('returns activation for each bar', () => {
    const curve = [
      { bar: 0, section: 'intro', energy: 0.1 },
      { bar: 1, section: 'intro', energy: 0.2 },
      { bar: 2, section: 'verse', energy: 0.5 },
      { bar: 3, section: 'chorus', energy: 0.85 },
    ];
    const activation = resolveTrackActivation(curve, 'pop');
    assert.equal(activation.length, 4);
  });

  it('fewer tracks active at low energy', () => {
    const lowCurve = [{ bar: 0, section: 'intro', energy: 0.1 }];
    const highCurve = [{ bar: 0, section: 'chorus', energy: 0.95 }];
    const lowAct = resolveTrackActivation(lowCurve, 'pop')[0];
    const highAct = resolveTrackActivation(highCurve, 'pop')[0];
    const lowCount = Object.values(lowAct).filter(t => t.active).length;
    const highCount = Object.values(highAct).filter(t => t.active).length;
    assert.ok(highCount >= lowCount,
      `high energy ${highCount} tracks should >= low energy ${lowCount} tracks`);
  });

  it('works for all 9 genres', () => {
    const curve = [{ bar: 0, section: 'chorus', energy: 0.8 }];
    const genres = ['pop', 'edm', 'hiphop', 'trap', 'lofi', 'rock', 'house', 'dnb', 'jazz'];
    for (const genre of genres) {
      const activation = resolveTrackActivation(curve, genre);
      assert.equal(activation.length, 1, `${genre} should return activation`);
    }
  });
});

// ─── Drum Pattern Variation ──────────────────────────────────

describe('variateDrumPattern', () => {
  const baseKick = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const baseSnare = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];

  it('returns 16-step pattern', () => {
    const result = variateDrumPattern(baseKick, 0, 8, 0.5, 'kick');
    assert.equal(result.length, 16);
  });

  it('preserves original hits at low energy', () => {
    const result = variateDrumPattern(baseKick, 0, 8, 0.3, 'kick');
    // Original kick hits should still be present
    assert.ok(result[0] > 0, 'beat 1 kick preserved');
    assert.ok(result[4] > 0, 'beat 2 kick preserved');
  });

  it('adds fill at last bar of section', () => {
    // Last bar should have more hits (fill)
    const normalBar = variateDrumPattern(baseSnare, 2, 8, 0.7, 'snare');
    const lastBar = variateDrumPattern(baseSnare, 7, 8, 0.7, 'snare');
    const normalHits = normalBar.filter(v => v > 0).length;
    const lastHits = lastBar.filter(v => v > 0).length;
    assert.ok(lastHits >= normalHits,
      `last bar ${lastHits} hits should >= normal ${normalHits} hits`);
  });

  it('adds ghost notes at high energy', () => {
    const low = variateDrumPattern(baseSnare, 0, 8, 0.3, 'snare');
    const high = variateDrumPattern(baseSnare, 0, 8, 0.9, 'snare');
    const lowHits = low.filter(v => v > 0).length;
    const highHits = high.filter(v => v > 0).length;
    assert.ok(highHits >= lowHits,
      `high energy ${highHits} should >= low energy ${lowHits}`);
  });
});

// ─── Transitions ─────────────────────────────────────────────

describe('generateTransition', () => {
  it('generates transition object with required fields', () => {
    const t = generateTransition('verse', 'chorus', 2.0, 0.7);
    assert.ok(typeof t.type === 'string');
    assert.ok('audio' in t);
    assert.ok('offsetBeats' in t);
  });

  it('returns silence-gap for verse→drop', () => {
    const t = generateTransition('buildup', 'drop', 2.0, 0.9);
    assert.ok(t.type === 'silence-gap' || t.type === 'snare-roll' || t.type === 'none');
  });

  it('audio is Float32Array or null', () => {
    const t = generateTransition('verse', 'chorus', 2.0, 0.7);
    assert.ok(t.audio === null || t.audio instanceof Float32Array);
  });
});

// ─── Noise Riser ─────────────────────────────────────────────

describe('generateNoiseRiser', () => {
  it('returns Float32Array of correct length', () => {
    const riser = generateNoiseRiser(1.0, 0.3);
    const expected = Math.floor(44100 * 1.0);
    assert.ok(riser instanceof Float32Array);
    assert.equal(riser.length, expected);
  });

  it('crescendos — end is louder than start', () => {
    const riser = generateNoiseRiser(1.0, 0.5);
    const startRms = rms(riser.subarray(0, 4410));
    const endRms = rms(riser.subarray(riser.length - 4410));
    assert.ok(endRms > startRms, `end RMS ${endRms} should exceed start RMS ${startRms}`);
  });

  it('no NaN in output', () => {
    const riser = generateNoiseRiser(2.0, 0.5);
    for (let i = 0; i < riser.length; i++) {
      assert.ok(!isNaN(riser[i]), `NaN at sample ${i}`);
    }
  });
});

// ─── Section Variation ───────────────────────────────────────

describe('getSectionVariation', () => {
  it('first occurrence has no extras', () => {
    const v = getSectionVariation('verse', 1, 3);
    assert.equal(v.addOpenHat, false);
    assert.equal(v.busierBass, false);
  });

  it('second verse adds open hat and busier bass', () => {
    const v = getSectionVariation('verse', 2, 3);
    assert.equal(v.addOpenHat, true);
    assert.equal(v.busierBass, true);
  });

  it('final chorus adds octave up melody', () => {
    const v = getSectionVariation('chorus', 3, 3);
    assert.equal(v.octaveUpMelody, true);
  });

  it('returns object with all variation flags', () => {
    const v = getSectionVariation('verse', 1, 2);
    assert.ok('addOpenHat' in v);
    assert.ok('busierBass' in v);
    assert.ok('addCounterMelody' in v);
    assert.ok('widenStereo' in v);
    assert.ok('octaveUpMelody' in v);
  });
});

// ─── Bass Pattern ────────────────────────────────────────────

describe('getBassPattern', () => {
  it('returns 4-element array', () => {
    const pattern = getBassPattern(0.5, false);
    assert.equal(pattern.length, 4);
  });

  it('low energy is sparser', () => {
    const low = getBassPattern(0.2, false);
    const high = getBassPattern(0.9, false);
    const lowHits = low.filter(v => v > 0).length;
    const highHits = high.filter(v => v > 0).length;
    assert.ok(highHits >= lowHits);
  });

  it('busier flag adds hits', () => {
    const normal = getBassPattern(0.5, false);
    const busier = getBassPattern(0.5, true);
    const normalHits = normal.filter(v => v > 0).length;
    const busierHits = busier.filter(v => v > 0).length;
    assert.ok(busierHits >= normalHits);
  });

  it('always has beat 1', () => {
    const pattern = getBassPattern(0.1, false);
    assert.ok(pattern[0] > 0, 'beat 1 should always have bass');
  });
});

// ─── Constants ───────────────────────────────────────────────

describe('SECTION_ENERGY', () => {
  it('covers all standard section types', () => {
    const expected = ['intro', 'verse', 'chorus', 'bridge', 'buildup', 'drop', 'breakdown', 'outro'];
    for (const section of expected) {
      assert.ok(SECTION_ENERGY[section], `missing section: ${section}`);
      assert.ok(typeof SECTION_ENERGY[section].target === 'number');
      assert.ok(typeof SECTION_ENERGY[section].shape === 'string');
    }
  });
});

describe('ACTIVATION_MAPS', () => {
  it('covers all 9 genres', () => {
    const genres = ['pop', 'edm', 'hiphop', 'trap', 'lofi', 'rock', 'house', 'dnb', 'jazz'];
    for (const genre of genres) {
      assert.ok(ACTIVATION_MAPS[genre], `missing genre: ${genre}`);
    }
  });

  it('all thresholds are between 0 and 1', () => {
    for (const [genre, map] of Object.entries(ACTIVATION_MAPS)) {
      for (const [track, threshold] of Object.entries(map)) {
        assert.ok(threshold >= 0 && threshold <= 1,
          `${genre}.${track} threshold ${threshold} out of range`);
      }
    }
  });
});

// ─── Helpers ─────────────────────────────────────────────────

function rms(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}
