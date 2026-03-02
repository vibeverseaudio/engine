import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GENRE_TRACK_PRESETS, PRESET_GENRES, resolveTrackEffects } from '../src/genre-presets.js';

const VALID_TRACKS = ['kick', 'snare', 'clap', 'hihat', 'bass', 'chords', 'melody', 'counterMelody', 'arp', 'pad'];
const INSERT_EFFECTS = ['compressor', 'saturation', 'chorus', 'bitcrusher', 'sidechain', 'eq'];
const SEND_EFFECTS = ['reverb', 'delay'];
const ALL_EFFECTS = [...INSERT_EFFECTS, ...SEND_EFFECTS];

describe('Genre Track Presets', () => {
  it('PRESET_GENRES matches GENRE_TRACK_PRESETS keys', () => {
    assert.deepStrictEqual(PRESET_GENRES, Object.keys(GENRE_TRACK_PRESETS));
  });

  it('covers all required genres', () => {
    const required = ['lofi', 'edm', 'hiphop', 'pop', 'trap', 'rock', 'house', 'dnb', 'jazz'];
    for (const genre of required) {
      assert.ok(PRESET_GENRES.includes(genre), `missing genre: ${genre}`);
    }
  });

  it('all track names are valid', () => {
    for (const [genre, tracks] of Object.entries(GENRE_TRACK_PRESETS)) {
      for (const track of Object.keys(tracks)) {
        assert.ok(VALID_TRACKS.includes(track), `invalid track '${track}' in genre '${genre}'`);
      }
    }
  });

  it('all effect names are valid', () => {
    for (const [genre, tracks] of Object.entries(GENRE_TRACK_PRESETS)) {
      for (const [track, effects] of Object.entries(tracks)) {
        for (const fx of Object.keys(effects)) {
          assert.ok(ALL_EFFECTS.includes(fx), `invalid effect '${fx}' on ${genre}/${track}`);
        }
      }
    }
  });

  it('insert effects have enabled:true when present', () => {
    for (const [genre, tracks] of Object.entries(GENRE_TRACK_PRESETS)) {
      for (const [track, effects] of Object.entries(tracks)) {
        for (const fx of INSERT_EFFECTS) {
          if (effects[fx] && fx !== 'eq') {
            assert.equal(effects[fx].enabled, true,
              `${genre}/${track}/${fx} should have enabled:true`);
          }
        }
      }
    }
  });

  it('send effects use sendLevel (number) when overriding level', () => {
    for (const [genre, tracks] of Object.entries(GENRE_TRACK_PRESETS)) {
      for (const [track, effects] of Object.entries(tracks)) {
        for (const fx of SEND_EFFECTS) {
          if (effects[fx] && effects[fx].sendLevel !== undefined) {
            assert.equal(typeof effects[fx].sendLevel, 'number',
              `${genre}/${track}/${fx}.sendLevel should be a number`);
          }
        }
      }
    }
  });

  it('every genre has at least one insert effect on harmonic tracks', () => {
    const harmonicTracks = ['chords', 'melody'];
    for (const genre of PRESET_GENRES) {
      const tracks = GENRE_TRACK_PRESETS[genre];
      let hasInsert = false;
      for (const track of harmonicTracks) {
        if (!tracks[track]) continue;
        for (const fx of INSERT_EFFECTS) {
          if (tracks[track][fx]?.enabled === true) {
            hasInsert = true;
            break;
          }
        }
        if (hasInsert) break;
      }
      assert.ok(hasInsert, `${genre} should have at least one insert effect on chords or melody`);
    }
  });

  it('pad track has effects in at least 7/9 genres', () => {
    let genresWithPadEffects = 0;
    for (const genre of PRESET_GENRES) {
      const padEffects = GENRE_TRACK_PRESETS[genre]?.pad || {};
      if (Object.keys(padEffects).length > 0) {
        genresWithPadEffects++;
      }
    }
    assert.ok(genresWithPadEffects >= 7,
      `pad track should have effects in at least 7 genres, got ${genresWithPadEffects}`);
  });

  it('jazz harmonic tracks have chorus', () => {
    const jazzTracks = GENRE_TRACK_PRESETS.jazz;
    const harmonicWithChorus = ['chords', 'melody', 'counterMelody', 'pad', 'arp'];
    for (const track of harmonicWithChorus) {
      assert.ok(jazzTracks[track]?.chorus?.enabled === true,
        `jazz/${track} should have chorus enabled`);
    }
  });
});

describe('resolveTrackEffects', () => {
  it('returns preset effects for known genre with no overrides', () => {
    const result = resolveTrackEffects('lofi', {});
    assert.ok(result.kick, 'should have kick effects');
    assert.ok(result.hihat?.bitcrusher?.enabled, 'lofi hihat should have bitcrusher');
  });

  it('returns empty object for unknown genre', () => {
    const result = resolveTrackEffects('nonexistent', {});
    assert.deepStrictEqual(result, {});
  });

  it('user overrides win per-effect within a track', () => {
    const overrides = {
      kick: { compressor: { enabled: true, threshold: -20, ratio: 8 } },
    };
    const result = resolveTrackEffects('lofi', overrides);
    // User compressor should override (lofi kick has no compressor, so it adds it)
    assert.equal(result.kick.compressor.enabled, true);
    assert.equal(result.kick.compressor.threshold, -20);
    // Original lofi kick eq should still be there
    assert.ok(result.kick.eq, 'preset eq should remain');
  });

  it('user can add effects to tracks not in preset', () => {
    const overrides = {
      clap: { compressor: { enabled: true, threshold: -10, ratio: 4 } },
    };
    const result = resolveTrackEffects('lofi', overrides);
    assert.ok(result.clap.compressor.enabled, 'should have user clap compressor');
  });

  it('user can disable send effects', () => {
    const overrides = {
      melody: { reverb: { enabled: false } },
    };
    const result = resolveTrackEffects('jazz', overrides);
    assert.equal(result.melody.reverb.enabled, false);
  });
});
