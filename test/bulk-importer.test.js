import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { WavWriter } from '../src/utils/wav-writer.js';
import { bulkImport } from '../src/import/bulk-importer.js';

const TEST_DIR = join(import.meta.dirname, '.fixtures-bulk-importer');
const SAMPLES_DIR = join(TEST_DIR, 'samples');
const CATALOG_DIR = join(TEST_DIR, 'catalog');
const SAMPLE_RATE = 44100;

/** Generate a test WAV file. */
function createTestWav(filePath, freq = 440, duration = 1.0) {
  const writer = new WavWriter(SAMPLE_RATE, 1, 16);
  const N = Math.floor(SAMPLE_RATE * duration);
  const samples = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    samples[i] = Math.sin(2 * Math.PI * freq * i / SAMPLE_RATE);
  }
  const buffer = writer.encode(samples);
  writeFileSync(filePath, buffer);
}

describe('Bulk Importer', () => {
  before(() => {
    // Create test fixture directory with some WAV files
    mkdirSync(join(SAMPLES_DIR, 'Bass'), { recursive: true });
    mkdirSync(join(SAMPLES_DIR, 'Drums', 'Loops'), { recursive: true });
    mkdirSync(CATALOG_DIR, { recursive: true });

    createTestWav(join(SAMPLES_DIR, 'Bass', 'sub_bass_C_90bpm.wav'), 65, 2.0);
    createTestWav(join(SAMPLES_DIR, 'Drums', 'Loops', 'drum_loop_120bpm.wav'), 200, 4.0);
    createTestWav(join(SAMPLES_DIR, 'synth_pad_Am.wav'), 440, 3.0);
  });

  after(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  it('should import WAV files from a directory', async () => {
    const result = await bulkImport(SAMPLES_DIR, {
      catalogDir: CATALOG_DIR,
      extractZips: false,
      analyze: false,
      source: 'test',
    });

    assert.equal(result.imported, 3);
    assert.equal(result.errors, 0);
    assert.equal(result.catalog.samples.length, 3);
  });

  it('should skip already-cataloged files on re-import', async () => {
    const result = await bulkImport(SAMPLES_DIR, {
      catalogDir: CATALOG_DIR,
      extractZips: false,
      analyze: false,
      source: 'test',
    });

    assert.equal(result.imported, 0);
    assert.equal(result.skipped, 3);
  });

  it('should parse filename metadata', async () => {
    // Use fresh catalog
    const freshCatalog = join(TEST_DIR, 'catalog2');
    mkdirSync(freshCatalog, { recursive: true });

    const result = await bulkImport(SAMPLES_DIR, {
      catalogDir: freshCatalog,
      extractZips: false,
      analyze: false,
      source: 'test',
    });

    const bassSample = result.catalog.samples.find(s => s.name.includes('sub_bass'));
    assert.ok(bassSample, 'Should find bass sample');
    assert.equal(bassSample.type, 'bass');
    assert.equal(bassSample.bpm, 90);

    const drumSample = result.catalog.samples.find(s => s.name.includes('drum_loop'));
    assert.ok(drumSample, 'Should find drum sample');
    assert.equal(drumSample.bpm, 120);

    rmSync(freshCatalog, { recursive: true, force: true });
  });

  it('should throw for non-existent directory', async () => {
    await assert.rejects(
      () => bulkImport('/nonexistent/path', { catalogDir: CATALOG_DIR }),
      /not found/
    );
  });
});
