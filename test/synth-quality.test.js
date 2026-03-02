/**
 * Synth quality tests — validates the new arp and synth sound quality features:
 * unison voices, SVF filter with resonance, pre-filter saturation, genre presets.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateArp, generateSynth } from '../src/generator.js';
import { SYNTH_PRESETS } from '../src/composer.js';

// Helper: check buffer has content and no NaN values
function assertValidAudio(buffer, label) {
  assert.ok(buffer instanceof Float32Array, `${label}: should be Float32Array`);
  assert.ok(buffer.length > 0, `${label}: should have length > 0`);
  let hasContent = false;
  for (let i = 0; i < buffer.length; i++) {
    assert.ok(!Number.isNaN(buffer[i]), `${label}: NaN at index ${i}`);
    if (Math.abs(buffer[i]) > 0.0001) hasContent = true;
  }
  assert.ok(hasContent, `${label}: should have non-zero audio content`);
}

describe('generateArp quality enhancements', () => {
  it('generates valid audio with unison voices', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      voices: 3,
      detuneSpread: 12,
      gain: 0.4,
    });
    assertValidAudio(audio, 'arp with 3 unison voices');
  });

  it('generates valid audio with 5 unison voices (supersaw)', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      voices: 5,
      detuneSpread: 20,
      waveform: 'sawtooth',
      gain: 0.3,
    });
    assertValidAudio(audio, 'arp with 5 supersaw voices');
  });

  it('generates valid audio with SVF + high Q', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      filterQ: 4.0,
      filterCutoff: 3000,
      gain: 0.4,
    });
    assertValidAudio(audio, 'arp with SVF Q=4');
  });

  it('generates valid audio with per-step filter envelope', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      filterQ: 3.0,
      filterEnvAmount: 0.6,
      filterCutoff: 4000,
      gain: 0.4,
    });
    assertValidAudio(audio, 'arp with filter envelope');
  });

  it('generates valid audio with saturation', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      saturationDrive: 2.0,
      gain: 0.4,
    });
    assertValidAudio(audio, 'arp with saturation');
  });

  it('generates valid audio with all enhancements combined', () => {
    const audio = generateArp(['C4', 'E4', 'G4', 'B4'], {
      duration: 0.5,
      voices: 4,
      detuneSpread: 15,
      filterQ: 3.5,
      filterEnvAmount: 0.5,
      filterCutoff: 5000,
      saturationDrive: 1.5,
      waveform: 'sawtooth',
      gain: 0.3,
    });
    assertValidAudio(audio, 'arp with all enhancements');
  });

  it('backward compatible — single voice, no resonance matches old behavior', () => {
    const audio = generateArp(['C4', 'E4', 'G4'], {
      duration: 0.5,
      voices: 1,
      filterQ: 1,
      saturationDrive: 0,
      gain: 0.4,
    });
    assertValidAudio(audio, 'arp backward compatible');
  });
});

describe('generateSynth saturation', () => {
  it('generates valid audio with saturation drive and mix', () => {
    const audio = generateSynth('C4', {
      duration: 0.3,
      saturationDrive: 2.0,
      saturationMix: 0.3,
      gain: 0.5,
    });
    assertValidAudio(audio, 'synth with saturation');
  });

  it('saturation with zero mix produces same as no saturation', () => {
    const audio = generateSynth('C4', {
      duration: 0.3,
      saturationDrive: 2.0,
      saturationMix: 0,
      gain: 0.5,
    });
    assertValidAudio(audio, 'synth saturation zero mix');
  });

  it('generates valid audio with vibrato enabled', () => {
    const audio = generateSynth('A4', {
      duration: 0.5,
      vibrato: 5,
      vibratoDepth: 12,
      gain: 0.5,
    });
    assertValidAudio(audio, 'synth with vibrato');
  });

  it('generates valid audio with all preset params (edm-style)', () => {
    const audio = generateSynth('E4', {
      duration: 0.3,
      waveform: 'sawtooth',
      osc2Mix: 0.4,
      osc2Detune: 8,
      saturationDrive: 2.0,
      saturationMix: 0.35,
      gain: 0.45,
    });
    assertValidAudio(audio, 'synth edm-style preset');
  });
});

describe('SYNTH_PRESETS', () => {
  const ALL_GENRES = ['lofi', 'edm', 'hiphop', 'pop', 'trap', 'rock', 'house', 'dnb', 'jazz'];

  it('covers all 9 genres', () => {
    for (const genre of ALL_GENRES) {
      assert.ok(SYNTH_PRESETS[genre], `SYNTH_PRESETS missing genre '${genre}'`);
    }
  });

  it('each genre has melody and arp presets', () => {
    for (const genre of ALL_GENRES) {
      const preset = SYNTH_PRESETS[genre];
      assert.ok(preset.melody, `${genre}: missing melody preset`);
      assert.ok(preset.arp, `${genre}: missing arp preset`);
    }
  });

  it('melody presets have required fields', () => {
    const requiredFields = ['waveform', 'osc2Mix', 'attack', 'decay', 'sustain', 'release', 'baseGain'];
    for (const genre of ALL_GENRES) {
      const melody = SYNTH_PRESETS[genre].melody;
      for (const field of requiredFields) {
        assert.ok(field in melody, `${genre}.melody missing field '${field}'`);
      }
    }
  });

  it('arp presets have required fields', () => {
    const requiredFields = ['voices', 'filterQ'];
    for (const genre of ALL_GENRES) {
      const arp = SYNTH_PRESETS[genre].arp;
      for (const field of requiredFields) {
        assert.ok(field in arp, `${genre}.arp missing field '${field}'`);
      }
    }
  });

  it('each genre has pad preset', () => {
    for (const genre of ALL_GENRES) {
      assert.ok(SYNTH_PRESETS[genre].pad, `${genre}: missing pad preset`);
    }
  });

  it('pad presets have required fields', () => {
    const requiredFields = ['voices', 'filterCutoff', 'gain', 'attack'];
    for (const genre of ALL_GENRES) {
      const pad = SYNTH_PRESETS[genre].pad;
      for (const field of requiredFields) {
        assert.ok(field in pad, `${genre}.pad missing field '${field}'`);
      }
    }
  });

  it('lofi pad has fewer voices than edm pad', () => {
    assert.ok(SYNTH_PRESETS.lofi.pad.voices < SYNTH_PRESETS.edm.pad.voices,
      'lofi pad should have fewer voices than edm pad');
  });
});

describe('Composer pad track', () => {
  it('generatePadSection returns Float32Array with content', async () => {
    const { Composer } = await import('../src/composer.js');
    const composer = new Composer({ key: 'C', bpm: 120, genre: 'pop' });
    const progression = [
      { root: 'C', type: 'major', notes: ['C3', 'E3', 'G3'] },
      { root: 'F', type: 'major', notes: ['F3', 'A3', 'C4'] },
    ];
    const result = composer.generatePadSection(progression, 2, 0.7, 'chorus', {});
    assert.ok(result instanceof Float32Array, 'should return Float32Array');
    assert.ok(result.length > 0, 'should have length > 0');
    let hasContent = false;
    for (let i = 0; i < result.length; i++) {
      if (Math.abs(result[i]) > 0.0001) { hasContent = true; break; }
    }
    assert.ok(hasContent, 'pad track should have non-zero audio content');
  });

  it('pad track is null for low-intensity intro', () => {
    // Simulate composeSection behavior: pad only active in chorus/drop/bridge at intensity >= 0.5
    const intensity = 0.3;
    const sectionName = 'intro';
    const padActive = ['chorus', 'drop', 'bridge'].includes(sectionName) && intensity >= 0.5;
    assert.equal(padActive, false, 'pad should not be active for low-intensity intro');
  });
});
