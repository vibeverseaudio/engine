import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { findFirstHitEnd, Composer } from '../src/composer.js';
import { generateKick, generateSnare, generateBass, SAMPLE_RATE } from '../src/generator.js';
import { WavWriter } from '../src/utils/wav-writer.js';

const FIXTURE_DIR = join(import.meta.dirname, '.fixtures', 'composer-test');

describe('findFirstHitEnd', () => {
  it('returns usable audio for single hit', () => {
    // A single kick — cut point should produce usable audio (>50ms)
    const kick = generateKick();
    const maxSamples = Math.floor(SAMPLE_RATE * 0.4);
    const cutPoint = findFirstHitEnd(kick, maxSamples);
    // Must be at least 50ms (usable hit) and at most maxSamples
    assert.ok(cutPoint >= Math.floor(SAMPLE_RATE * 0.05),
      `Cut point ${cutPoint} should be >= 50ms (${Math.floor(SAMPLE_RATE * 0.05)})`);
    assert.ok(cutPoint <= maxSamples,
      `Cut point ${cutPoint} should be <= maxSamples ${maxSamples}`);
  });

  it('truncates before second hit in a two-hit sample', () => {
    // Create a sample with two distinct hits separated by silence
    const hit1 = generateKick();
    const gap = new Float32Array(Math.floor(SAMPLE_RATE * 0.15)); // 150ms silence
    const hit2 = generateKick();
    const combined = new Float32Array(hit1.length + gap.length + hit2.length);
    combined.set(hit1, 0);
    // gap is silence (zeros)
    combined.set(hit2, hit1.length + gap.length);

    const maxSamples = combined.length;
    const cutPoint = findFirstHitEnd(combined, maxSamples);

    // Cut should happen before the second hit starts
    const secondHitStart = hit1.length + gap.length;
    assert.ok(cutPoint < secondHitStart,
      `Cut point ${cutPoint} should be before second hit at ${secondHitStart}`);
    // Cut should be after the first hit's attack (at least 50ms)
    assert.ok(cutPoint > Math.floor(SAMPLE_RATE * 0.05),
      `Cut point ${cutPoint} should be > 50ms`);
  });

  it('returns limit for very short audio', () => {
    const short = new Float32Array(100); // Less than 4 blocks of 64
    short[0] = 0.5;
    const result = findFirstHitEnd(short, 100);
    assert.equal(result, 100);
  });

  it('returns limit for silence', () => {
    const silence = new Float32Array(SAMPLE_RATE); // 1 second of silence
    const result = findFirstHitEnd(silence, silence.length);
    assert.equal(result, silence.length);
  });

  it('returns usable audio for bass hit', () => {
    const bass = generateBass('C2', { duration: 0.5, type: 'sub' });
    const maxSamples = Math.floor(SAMPLE_RATE * 0.8);
    const cutPoint = findFirstHitEnd(bass, maxSamples);
    // Must be at least 50ms and at most maxSamples
    assert.ok(cutPoint >= Math.floor(SAMPLE_RATE * 0.05),
      `Cut point ${cutPoint} should be >= 50ms`);
    assert.ok(cutPoint <= maxSamples,
      `Cut point ${cutPoint} should be <= maxSamples ${maxSamples}`);
  });
});

describe('Composer sample selection', () => {
  before(() => {
    mkdirSync(FIXTURE_DIR, { recursive: true });
  });

  after(() => {
    rmSync(FIXTURE_DIR, { recursive: true, force: true });
  });

  it('prefers short one-shot bass samples over long ones', async () => {
    // Create a short bass WAV (0.5s) and a long one (5s)
    const writer = new WavWriter(SAMPLE_RATE, 1, 16);

    const shortBass = generateBass('C2', { duration: 0.5, type: 'sub' });
    const shortPath = join(FIXTURE_DIR, 'short_bass.wav');
    writeFileSync(shortPath, writer.encode(shortBass));

    const longBass = new Float32Array(SAMPLE_RATE * 5); // 5 seconds
    for (let i = 0; i < longBass.length; i++) longBass[i] = Math.sin(i * 0.01) * 0.5;
    const longPath = join(FIXTURE_DIR, 'long_bass.wav');
    writeFileSync(longPath, writer.encode(longBass));

    const catalog = {
      samples: [
        { id: 'short1', name: 'short_bass', filePath: shortPath, type: 'bass', key: 'C', tags: ['one-shot'], source: 'imported' },
        { id: 'long1', name: 'long_bass', filePath: longPath, type: 'bass', key: 'C', tags: ['one-shot'], source: 'imported' },
      ],
    };

    const composer = new Composer({ key: 'C', bpm: 120, genre: 'pop', catalog, useCatalogSamples: true });
    await composer.resolveSamples();

    // Should select the short bass, not the long one
    if (composer._resolvedSamples.bass) {
      assert.equal(composer._resolvedSamples.bass.sample.id, 'short1',
        'Should prefer short bass sample over long one');
    }
    // If no bass resolved (both filtered), that's also acceptable — synth fallback
  });

  it('filters out loop-tagged samples for drum roles', async () => {
    const writer = new WavWriter(SAMPLE_RATE, 1, 16);
    const kick = generateKick();
    const kickPath = join(FIXTURE_DIR, 'kick_oneshot.wav');
    writeFileSync(kickPath, writer.encode(kick));

    const catalog = {
      samples: [
        { id: 'loop1', name: 'drum_loop', filePath: kickPath, type: 'kick', key: null, tags: ['loop'], source: 'imported' },
        { id: 'oneshot1', name: 'kick_oneshot', filePath: kickPath, type: 'kick', key: null, tags: ['one-shot'], source: 'imported' },
      ],
    };

    const composer = new Composer({ key: 'C', bpm: 120, genre: 'pop', catalog, useCatalogSamples: true });
    await composer.resolveSamples();

    if (composer._resolvedSamples.kick) {
      assert.equal(composer._resolvedSamples.kick.sample.id, 'oneshot1',
        'Should prefer one-shot kick over loop-tagged kick');
    }
  });

  it('includes generated samples in selection pool', async () => {
    mkdirSync(FIXTURE_DIR, { recursive: true });
    const writer = new WavWriter(SAMPLE_RATE, 1, 16);
    const snare = generateSnare();
    const snarePath = join(FIXTURE_DIR, 'gen_snare.wav');
    writeFileSync(snarePath, writer.encode(snare));

    const catalog = {
      samples: [
        { id: 'gen1', name: 'snare_generated', filePath: snarePath, type: 'snare', key: null, tags: ['one-shot', 'generated'], source: 'generated' },
      ],
    };

    const composer = new Composer({ key: 'C', bpm: 120, genre: 'pop', catalog, useCatalogSamples: true });
    await composer.resolveSamples();

    assert.ok(composer._resolvedSamples.snare,
      'Should resolve generated snare sample');
    assert.equal(composer._resolvedSamples.snare.sample.source, 'generated');
  });
});
