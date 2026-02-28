import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadKits, saveKit, deleteKit, autoGenerateKit } from '../src/kits.js';

const TEST_DIR = join(import.meta.dirname, '.fixtures', 'kits-test');
const KITS_DIR = join(TEST_DIR, 'kits');

describe('kits', () => {
  before(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
    mkdirSync(KITS_DIR, { recursive: true });
  });

  after(() => {
    rmSync(TEST_DIR, { recursive: true, force: true });
  });

  // ─── loadKits ───────────────────────────────────────────────────────────

  describe('loadKits', () => {
    it('returns empty array for empty directory', async () => {
      const emptyDir = join(TEST_DIR, 'empty-kits');
      mkdirSync(emptyDir, { recursive: true });
      const kits = await loadKits(emptyDir);
      assert.ok(Array.isArray(kits));
      assert.equal(kits.length, 0);
    });

    it('loads JSON kit files', async () => {
      const dir = join(TEST_DIR, 'load-test');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'kit1.json'), JSON.stringify({
        id: 'kit1', name: 'Test Kit', slots: {}, createdAt: '2025-01-01T00:00:00Z'
      }));
      const kits = await loadKits(dir);
      assert.equal(kits.length, 1);
      assert.equal(kits[0].name, 'Test Kit');
    });

    it('skips corrupt JSON files', async () => {
      const dir = join(TEST_DIR, 'corrupt-test');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'good.json'), JSON.stringify({
        id: 'good', name: 'Good', slots: {}, createdAt: '2025-01-01T00:00:00Z'
      }));
      writeFileSync(join(dir, 'bad.json'), '{not valid json!!!');
      const kits = await loadKits(dir);
      assert.equal(kits.length, 1);
      assert.equal(kits[0].id, 'good');
    });

    it('sorts newest first', async () => {
      const dir = join(TEST_DIR, 'sort-test');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'old.json'), JSON.stringify({
        id: 'old', name: 'Old', slots: {}, createdAt: '2024-01-01T00:00:00Z'
      }));
      writeFileSync(join(dir, 'new.json'), JSON.stringify({
        id: 'new', name: 'New', slots: {}, createdAt: '2025-06-01T00:00:00Z'
      }));
      const kits = await loadKits(dir);
      assert.equal(kits[0].id, 'new');
      assert.equal(kits[1].id, 'old');
    });

    it('creates directory if missing', async () => {
      const dir = join(TEST_DIR, 'nonexistent', 'nested', 'kits');
      const kits = await loadKits(dir);
      assert.ok(Array.isArray(kits));
      assert.equal(kits.length, 0);
    });
  });

  // ─── saveKit ────────────────────────────────────────────────────────────

  describe('saveKit', () => {
    it('writes kit file to disk', async () => {
      const saved = await saveKit(KITS_DIR, { name: 'My Kit', slots: { kick: 'sample1' } });
      assert.ok(saved.id, 'should have id');
      const loaded = await loadKits(KITS_DIR);
      const found = loaded.find(k => k.id === saved.id);
      assert.ok(found, 'saved kit should be loadable');
      assert.equal(found.name, 'My Kit');
    });

    it('auto-generates id and createdAt', async () => {
      const saved = await saveKit(KITS_DIR, { name: 'Auto Fields', slots: {} });
      assert.ok(saved.id, 'should auto-generate id');
      assert.ok(saved.createdAt, 'should auto-generate createdAt');
    });

    it('preserves existing fields', async () => {
      const saved = await saveKit(KITS_DIR, {
        id: 'custom-id',
        name: 'Custom',
        slots: { bass: 'bass1' },
        genre: 'lofi',
        tags: ['chill'],
        createdAt: '2025-03-15T00:00:00Z'
      });
      assert.equal(saved.id, 'custom-id');
      assert.equal(saved.genre, 'lofi');
      assert.deepEqual(saved.tags, ['chill']);
      assert.equal(saved.createdAt, '2025-03-15T00:00:00Z');
    });
  });

  // ─── deleteKit ──────────────────────────────────────────────────────────

  describe('deleteKit', () => {
    it('deletes existing kit and returns true', async () => {
      const saved = await saveKit(KITS_DIR, { name: 'To Delete', slots: {} });
      const result = await deleteKit(KITS_DIR, saved.id);
      assert.equal(result, true);
      const kits = await loadKits(KITS_DIR);
      assert.ok(!kits.find(k => k.id === saved.id), 'kit should be gone');
    });

    it('returns false for nonexistent kit', async () => {
      const result = await deleteKit(KITS_DIR, 'nonexistent-id-999');
      assert.equal(result, false);
    });
  });

  // ─── autoGenerateKit ───────────────────────────────────────────────────

  describe('autoGenerateKit', () => {
    /** Minimal mock catalog for autoGenerateKit. */
    function mockCatalog(entries) {
      return {
        samples: entries,
        getAll() { return this.samples; },
        getByType(type) { return this.samples.filter(e => e.type === type); },
        getById(id) { return this.samples.find(e => e.id === id); }
      };
    }

    it('fills slots from catalog', () => {
      const entries = [
        { id: 'k1', type: 'kick', key: 'C', bpm: 120, features: { rms: 0.5, peak: 0.9, crestFactor: 1.8, zeroCrossingRate: 0.02, spectralCentroid: 100, spectralBandwidth: 200, spectralRolloff: 500, spectralFlatness: 0.1, mfccMean: [5, -2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], attackTime: 0.001, decayTime: 0.05, sustainLevel: 0.1 } },
        { id: 's1', type: 'snare', key: 'C', bpm: 120, features: { rms: 0.4, peak: 0.85, crestFactor: 2.1, zeroCrossingRate: 0.1, spectralCentroid: 3000, spectralBandwidth: 2000, spectralRolloff: 6000, spectralFlatness: 0.5, mfccMean: [8, -3, 2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0], attackTime: 0.001, decayTime: 0.08, sustainLevel: 0.05 } },
        { id: 'b1', type: 'bass', key: 'C', bpm: 120, features: { rms: 0.6, peak: 0.95, crestFactor: 1.6, zeroCrossingRate: 0.01, spectralCentroid: 80, spectralBandwidth: 100, spectralRolloff: 300, spectralFlatness: 0.05, mfccMean: [12, -6, 3, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0], attackTime: 0.01, decayTime: 0.2, sustainLevel: 0.7 } },
      ];
      const kit = autoGenerateKit(mockCatalog(entries), {});
      assert.ok(kit.slots, 'kit should have slots');
      assert.ok(Object.keys(kit.slots).length > 0, 'should fill at least one slot');
    });

    it('returns empty slots when no features available', () => {
      const entries = [
        { id: 'k1', type: 'kick' },
        { id: 's1', type: 'snare' },
      ];
      const kit = autoGenerateKit(mockCatalog(entries), {});
      // Should still return a kit object, just may have fewer slots
      assert.ok(kit, 'should return a kit');
      assert.ok(kit.slots !== undefined, 'should have slots object');
    });

    it('includes auto-generated tag', () => {
      const entries = [
        { id: 'k1', type: 'kick', key: 'C', bpm: 120, features: { rms: 0.5, peak: 0.9, crestFactor: 1.8, zeroCrossingRate: 0.02, spectralCentroid: 100, spectralBandwidth: 200, spectralRolloff: 500, spectralFlatness: 0.1, mfccMean: [5, -2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], attackTime: 0.001, decayTime: 0.05, sustainLevel: 0.1 } },
      ];
      const kit = autoGenerateKit(mockCatalog(entries), {});
      assert.ok(kit.tags && kit.tags.includes('auto-generated'),
        'should have auto-generated tag');
    });

    it('does not produce duplicate slots', () => {
      const entries = [];
      // Create multiple samples of the same type
      for (let i = 0; i < 5; i++) {
        entries.push({
          id: `k${i}`, type: 'kick', key: 'C', bpm: 120,
          features: { rms: 0.3 + i * 0.1, peak: 0.8, crestFactor: 2, zeroCrossingRate: 0.02, spectralCentroid: 100 + i * 50, spectralBandwidth: 200, spectralRolloff: 500, spectralFlatness: 0.1, mfccMean: [5, -2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], attackTime: 0.001, decayTime: 0.05, sustainLevel: 0.1 }
        });
      }
      const kit = autoGenerateKit(mockCatalog(entries), {});
      const slotValues = Object.values(kit.slots);
      const unique = new Set(slotValues);
      assert.equal(slotValues.length, unique.size, 'no duplicate sample IDs in slots');
    });
  });
});
