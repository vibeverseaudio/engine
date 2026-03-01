import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Mixer } from '../src/mixer.js';
import { mkdirSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SAMPLE_RATE = 44100;
const TEST_DIR = join(import.meta.dirname, '.fixtures', 'mixer-effects-test');

/** Generate a sine wave. */
function sine(freq, dur) {
  const N = Math.floor(SAMPLE_RATE * dur);
  const buf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    buf[i] = Math.sin(2 * Math.PI * freq * i / SAMPLE_RATE);
  }
  return buf;
}

/** RMS of a buffer. */
function rms(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

/** Build a minimal arrangement the Mixer can render. */
function makeArrangement() {
  const dur = 2.0; // seconds
  const totalSamples = Math.floor(SAMPLE_RATE * dur);
  return {
    totalSamples,
    sampleRate: SAMPLE_RATE,
    genre: 'pop',
    sections: [{
      name: 'test',
      duration: dur,
      bars: 4,
      intensity: 0.7,
      drums: {
        kick: sine(80, dur),
        snare: sine(200, dur),
        hihat: sine(8000, dur),
      },
      bass: sine(60, dur),
      melody: sine(880, dur),
      chords: null,
      arp: null,
      pad: null,
    }],
  };
}

/** Compare two stereo renders and return per-sample max absolute difference. */
function stereoMaxDiff(a, b) {
  let max = 0;
  for (let i = 0; i < a.left.length; i++) {
    max = Math.max(max, Math.abs(a.left[i] - b.left[i]), Math.abs(a.right[i] - b.right[i]));
  }
  return max;
}

describe('Mixer with effects', () => {
  before(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(TEST_DIR, { recursive: true });
  });

  after(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  // Baseline
  it('renders non-silent output without effects', () => {
    const mixer = new Mixer({ sampleRate: SAMPLE_RATE });
    const audio = mixer.render(makeArrangement());
    assert.ok(rms(audio.left) > 0.01, 'left channel should be non-silent');
    assert.ok(rms(audio.right) > 0.01, 'right channel should be non-silent');
  });

  // Per-track effects
  it('per-track saturation alters output', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withFx = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: { bass: { saturation: { enabled: true, drive: 5, mix: 1.0 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withFx) > 0.001, 'saturation should alter mix');
  });

  it('per-track compressor alters output', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withFx = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: { melody: { compressor: { enabled: true, threshold: -20, ratio: 8 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withFx) > 0.001, 'compressor should alter mix');
  });

  it('per-track chorus alters output', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withFx = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: { melody: { chorus: { enabled: true, rate: 2, depth: 5, mix: 0.8 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withFx) > 0.001, 'chorus should alter mix');
  });

  it('per-track bitcrusher alters output', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withFx = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: { hihat: { bitcrusher: { enabled: true, bits: 4, rateReduction: 4 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withFx) > 0.001, 'bitcrusher should alter mix');
  });

  it('per-track sidechain ducks against kick', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withFx = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: { bass: { sidechain: { enabled: true, amount: 0.9, threshold: 0.05 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withFx) > 0.001, 'sidechain should alter mix');
  });

  it('disable reverb send per track', () => {
    const withReverb = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: {
        snare: { reverb: { sendLevel: 0.2 } },
        melody: { reverb: { sendLevel: 0.25 } },
      },
    }).render(makeArrangement());
    const noReverb = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: {
        snare: { reverb: { enabled: false } },
        melody: { reverb: { enabled: false } },
      },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(withReverb, noReverb) > 0.0001, 'disabling reverb should change output');
  });

  it('disable delay send per track', () => {
    const withDelay = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: {
        melody: { delay: { sendLevel: 0.2 } },
      },
    }).render(makeArrangement());
    const noDelay = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: {
        melody: { delay: { enabled: false } },
      },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(withDelay, noDelay) > 0.0001, 'disabling delay should change output');
  });

  it('multiple effects chained on one track', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withChain = new Mixer({
      sampleRate: SAMPLE_RATE,
      trackEffects: {
        bass: {
          compressor: { enabled: true, threshold: -15, ratio: 6 },
          saturation: { enabled: true, drive: 3, mix: 0.5 },
          sidechain: { enabled: true, amount: 0.7 },
        },
      },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withChain) > 0.001, 'chained effects should alter mix');
  });

  // Export
  it('exportWav writes a valid WAV file', async () => {
    const mixer = new Mixer({ sampleRate: SAMPLE_RATE });
    const audio = mixer.render(makeArrangement());
    const outPath = join(TEST_DIR, 'test-mix.wav');
    const result = await mixer.exportWav(audio, outPath);

    assert.ok(existsSync(outPath), 'WAV file should exist');
    assert.ok(result.size > 0, 'file should be non-empty');
    assert.ok(result.duration > 0, 'duration should be positive');

    // Check WAV header magic bytes
    const header = readFileSync(outPath).subarray(0, 4);
    assert.equal(header.toString('ascii'), 'RIFF');
  });

  // Genre preset effects
  it('genre preset alters output vs baseline', () => {
    const baseline = new Mixer({ sampleRate: SAMPLE_RATE }).render(makeArrangement());
    const withGenre = new Mixer({ sampleRate: SAMPLE_RATE, genre: 'lofi' }).render(makeArrangement());
    assert.ok(stereoMaxDiff(baseline, withGenre) > 0.001, 'genre preset should alter output');
  });

  it('user trackEffects override genre preset', () => {
    const genreOnly = new Mixer({ sampleRate: SAMPLE_RATE, genre: 'edm' }).render(makeArrangement());
    const withOverride = new Mixer({
      sampleRate: SAMPLE_RATE,
      genre: 'edm',
      trackEffects: { bass: { saturation: { enabled: true, drive: 8, mix: 1.0 } } },
    }).render(makeArrangement());
    assert.ok(stereoMaxDiff(genreOnly, withOverride) > 0.001, 'user override should change output');
  });

  it('limiter prevents clipping on hot signal', () => {
    const arr = makeArrangement();
    // Boost all track volumes to create hot signal
    const mixer = new Mixer({ sampleRate: SAMPLE_RATE, masterGain: 1.5 });
    const audio = mixer.render(arr);
    // After master bus (which includes limiter), peak should be <= 0.95 (final normalize target)
    let pk = 0;
    for (let i = 0; i < audio.left.length; i++) {
      pk = Math.max(pk, Math.abs(audio.left[i]), Math.abs(audio.right[i]));
    }
    assert.ok(pk <= 0.96, `peak ${pk} should be within safe range after limiting`);
  });

  it('exportStems creates one WAV per track', async () => {
    const mixer = new Mixer({ sampleRate: SAMPLE_RATE });
    const arrangement = makeArrangement();
    const stemsDir = join(TEST_DIR, 'stems');
    const stems = await mixer.exportStems(arrangement, stemsDir);

    assert.ok(stems.length >= 4, `should have at least 4 stems, got ${stems.length}`);
    for (const stem of stems) {
      assert.ok(existsSync(stem.path), `stem ${stem.name} should exist`);
      assert.ok(stem.size > 0, `stem ${stem.name} should be non-empty`);
    }

    // Each track should have its own file
    const files = readdirSync(stemsDir).filter(f => f.endsWith('.wav'));
    assert.ok(files.includes('kick.wav'), 'should have kick stem');
    assert.ok(files.includes('bass.wav'), 'should have bass stem');
    assert.ok(files.includes('melody.wav'), 'should have melody stem');
  });
});
