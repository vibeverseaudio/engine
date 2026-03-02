import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SampleCatalog } from '../src/catalog.js';

const FIXTURE_ROOT = join(import.meta.dirname, '.fixtures', 'catalog-test');

describe('SampleCatalog serialization and metadata', () => {
  before(() => {
    rmSync(FIXTURE_ROOT, { recursive: true, force: true });
    mkdirSync(FIXTURE_ROOT, { recursive: true });
  });

  after(() => {
    rmSync(FIXTURE_ROOT, { recursive: true, force: true });
  });

  it('save omits audioData and preserves classification metadata', async () => {
    const catalogDir = join(FIXTURE_ROOT, 'save');
    mkdirSync(catalogDir, { recursive: true });

    const catalog = new SampleCatalog(catalogDir);
    catalog.add({
      type: 'synth',
      name: 'lead_loop',
      key: 'C',
      bpm: 120,
      tags: ['loop', 'minor'],
      duration: 1.25,
      source: 'imported',
      filePath: '/tmp/lead_loop.wav',
      classification: 'loop',
      keyMode: 'minor',
      keyConfidence: 0.82,
      bpmConfidence: 0.77,
      audioData: new Float32Array([0.1, -0.1, 0.2]),
    });

    await catalog.save();

    const raw = await readFile(join(catalogDir, 'catalog.json'), 'utf8');
    const parsed = JSON.parse(raw);

    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].classification, 'loop');
    assert.equal(parsed[0].keyMode, 'minor');
    assert.equal(parsed[0].keyConfidence, 0.82);
    assert.equal(parsed[0].bpmConfidence, 0.77);
    assert.equal(Object.prototype.hasOwnProperty.call(parsed[0], 'audioData'), false);
    assert.equal(raw.includes('"audioData"'), false);
  });

  it('load normalizes legacy entries and infers classification from tags', async () => {
    const catalogDir = join(FIXTURE_ROOT, 'legacy');
    mkdirSync(catalogDir, { recursive: true });

    const legacy = [{
      id: 'legacy_1',
      name: 'old_entry',
      type: 'bass',
      key: 'A',
      bpm: 95,
      tags: ['one-shot', 'minor'],
      duration: 0.8,
      source: 'imported',
      filePath: '/tmp/old_entry.wav',
      audioData: { 0: 1, 1: -1 },
    }];

    await writeFile(join(catalogDir, 'catalog.json'), JSON.stringify(legacy, null, 2));

    const catalog = new SampleCatalog(catalogDir);
    await catalog.load();

    assert.equal(catalog.samples.length, 1);
    assert.equal(catalog.samples[0].classification, 'one-shot');
    assert.equal(catalog.samples[0].keyMode, 'minor');
    assert.equal(Object.prototype.hasOwnProperty.call(catalog.samples[0], 'audioData'), false);
    assert.equal(catalog.needsCompaction, true);
  });
});
