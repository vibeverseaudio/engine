import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseFilename } from '../src/import/filename-parser.js';

describe('Filename Parser', () => {
  describe('BPM extraction', () => {
    it('should extract BPM from _129bpm pattern', () => {
      const result = parseFilename('/samples/BV_feel so bad_155bpm_Gmin_Stack_Loop_Synth.wav');
      assert.equal(result.bpm, 155);
    });

    it('should extract BPM from BPM120 pattern', () => {
      const result = parseFilename('/samples/lead_BPM120_Am.wav');
      assert.equal(result.bpm, 120);
    });

    it('should extract BPM from 90bpm pattern', () => {
      const result = parseFilename('/samples/bass_90bpm_C.wav');
      assert.equal(result.bpm, 90);
    });

    it('should not extract invalid BPM', () => {
      const result = parseFilename('/samples/track_5bpm.wav');
      assert.equal(result.bpm, null);
    });
  });

  describe('Key extraction', () => {
    it('should extract minor key from _Gmin pattern', () => {
      const result = parseFilename('/samples/BV_feel so bad_155bpm_Gmin_Stack_Loop_Synth.wav');
      assert.equal(result.key, 'G');
      assert.equal(result.mode, 'minor');
    });

    it('should extract key from _Am pattern', () => {
      const result = parseFilename('/samples/synth_Am_loop.wav');
      assert.equal(result.key, 'A');
      assert.equal(result.mode, 'minor');
    });

    it('should extract key from _Cmaj pattern', () => {
      const result = parseFilename('/samples/pad_Cmaj_long.wav');
      assert.equal(result.key, 'C');
      assert.equal(result.mode, 'major');
    });

    it('should extract key with flat and convert to sharp', () => {
      const result = parseFilename('/samples/bass_Bbm_groove.wav');
      assert.equal(result.key, 'A#');
      assert.equal(result.mode, 'minor');
    });

    it('should extract key from _Fmin pattern', () => {
      const result = parseFilename('/samples/arp_Fmin_128bpm.wav');
      assert.equal(result.key, 'F');
      assert.equal(result.mode, 'minor');
    });

    it('should extract key from KeyG pattern', () => {
      const result = parseFilename('/samples/loop_KeyG_120bpm.wav');
      assert.equal(result.key, 'G');
    });
  });

  describe('Type detection', () => {
    it('should detect type from directory path', () => {
      const result = parseFilename('/Music/Samples/Bass/deep_sub_C.wav');
      assert.equal(result.type, 'bass');
    });

    it('should detect drum type', () => {
      const result = parseFilename('/Music/Samples/Drums/break_loop.wav');
      assert.equal(result.type, 'drums');
    });

    it('should detect kick type from filename', () => {
      const result = parseFilename('/Music/Samples/Drums/kick_808.wav');
      assert.equal(result.type, 'kick');
    });

    it('should detect synth type', () => {
      const result = parseFilename('/Music/Samples/Synth/lead_saw.wav');
      assert.equal(result.type, 'synth');
    });

    it('should detect vocal type', () => {
      const result = parseFilename('/Music/Samples/Vocal/vox_chop_01.wav');
      assert.equal(result.type, 'vocal');
    });

    it('should detect pad type from filename', () => {
      const result = parseFilename('/Music/atmosphere_warm.wav');
      assert.equal(result.type, 'pad');
    });
  });

  describe('Classification tags', () => {
    it('should tag one-shots from directory', () => {
      const result = parseFilename('/Samples/One_Shots/kick_hard.wav');
      assert.ok(result.tags.includes('one-shot'));
    });

    it('should tag loops from directory', () => {
      const result = parseFilename('/Samples/Loops/drum_loop_120.wav');
      assert.ok(result.tags.includes('loop'));
    });
  });

  describe('Real-world filenames', () => {
    it('should parse BV_feel so bad_155bpm_Gmin_Stack_Loop_Synth.wav', () => {
      const result = parseFilename('/Samples/Synth/Loop/BV_feel so bad_155bpm_Gmin_Stack_Loop_Synth.wav');
      assert.equal(result.bpm, 155);
      assert.equal(result.key, 'G');
      assert.equal(result.mode, 'minor');
      assert.equal(result.type, 'synth');
      assert.ok(result.tags.includes('loop'));
    });

    it('should extract name without extension', () => {
      const result = parseFilename('/Samples/my_cool_sample.wav');
      assert.equal(result.name, 'my_cool_sample');
    });
  });
});
