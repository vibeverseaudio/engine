/**
 * Kit management — curated groups of samples that "go together".
 * Kits are stored as JSON files in the kits/ directory.
 *
 * Auto-generation uses compatibility scoring to pick complementary
 * samples across different track roles.
 */

import { readFile, writeFile, readdir, unlink, mkdir } from 'fs/promises';
import { join } from 'path';
import { compatibility } from './analysis/sample-similarity.js';

/**
 * @typedef {Object} Kit
 * @property {string} id
 * @property {string} name
 * @property {string} [genre]
 * @property {string} [key]
 * @property {number} [bpm]
 * @property {Object<string, string>} slots - Map of trackType -> sampleId
 * @property {string[]} [tags]
 * @property {string} createdAt
 */

const TRACK_ROLES = ['kick', 'snare', 'hihat', 'clap', 'bass', 'pad', 'synth'];

/**
 * Load all kits from disk.
 * @param {string} kitsDir
 * @returns {Promise<Kit[]>}
 */
export async function loadKits(kitsDir) {
  try {
    await mkdir(kitsDir, { recursive: true });
    const files = await readdir(kitsDir);
    const kits = [];

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const data = await readFile(join(kitsDir, file), 'utf-8');
        kits.push(JSON.parse(data));
      } catch {
        // Skip corrupt files
      }
    }

    return kits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  } catch {
    return [];
  }
}

/**
 * Save a kit to disk.
 * @param {string} kitsDir
 * @param {Kit} kit
 */
export async function saveKit(kitsDir, kit) {
  await mkdir(kitsDir, { recursive: true });
  if (!kit.id) {
    kit.id = `kit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }
  if (!kit.createdAt) {
    kit.createdAt = new Date().toISOString();
  }
  await writeFile(join(kitsDir, `${kit.id}.json`), JSON.stringify(kit, null, 2));
  return kit;
}

/**
 * Delete a kit from disk.
 * @param {string} kitsDir
 * @param {string} kitId
 */
export async function deleteKit(kitsDir, kitId) {
  try {
    await unlink(join(kitsDir, `${kitId}.json`));
    return true;
  } catch {
    return false;
  }
}

/**
 * Auto-generate a kit using compatibility scoring.
 *
 * Algorithm:
 * 1. Pick a seed sample (or use provided seed)
 * 2. For each remaining slot, score candidates by compatibility against the kit's centroid
 * 3. Pick the highest-scoring candidate
 * 4. Recompute the centroid
 *
 * @param {Object} catalog - SampleCatalog instance
 * @param {Object} [opts]
 * @param {string} [opts.genre]
 * @param {string} [opts.key]
 * @param {number} [opts.bpm]
 * @param {string} [opts.seedId] - Sample ID to use as seed
 * @returns {Kit}
 */
export function autoGenerateKit(catalog, opts = {}) {
  const { genre, key, bpm, seedId } = opts;
  const samples = catalog.samples.filter(s => s.features);

  if (samples.length === 0) {
    return {
      id: `kit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: genre ? `${genre} Kit` : 'Auto Kit',
      genre, key, bpm,
      slots: {},
      tags: ['auto-generated'],
      createdAt: new Date().toISOString(),
    };
  }

  const TYPE_ALIASES = {
    kick:  ['kick', 'drums'],
    snare: ['snare', 'drums'],
    hihat: ['hihat', 'drums', 'percussion'],
    clap:  ['clap', 'drums', 'percussion'],
    bass:  ['bass'],
    synth: ['synth', 'keys', 'guitar', 'lead', 'pluck'],
    pad:   ['pad', 'strings', 'atmosphere', 'ambient', 'chord'],
  };

  const slots = {};
  const pickedEntries = [];

  // Determine seed
  let seed;
  if (seedId) {
    seed = samples.find(s => s.id === seedId);
  }
  if (!seed) {
    // Pick a seed that matches genre/key/bpm preferences
    const scored = samples.map(s => {
      let score = Math.random();
      if (key && s.key === key) score += 5;
      if (bpm && s.bpm && Math.abs(s.bpm - bpm) <= 10) score += 3;
      return { sample: s, score };
    });
    scored.sort((a, b) => b.score - a.score);
    seed = scored[0].sample;
  }

  // Place seed in its natural slot
  const seedSlot = TYPE_ALIASES[seed.type] ? seed.type : 'synth';
  if (TRACK_ROLES.includes(seedSlot)) {
    slots[seedSlot] = seed.id;
    pickedEntries.push(seed);
  }

  // Fill remaining slots
  for (const role of TRACK_ROLES) {
    if (slots[role]) continue;

    const aliases = TYPE_ALIASES[role] || [role];
    const candidates = samples.filter(s =>
      aliases.includes(s.type) && !Object.values(slots).includes(s.id)
    );
    if (candidates.length === 0) continue;

    // Score by compatibility against the kit's current centroid
    const scored = candidates.map(candidate => {
      let score = 0;
      for (const picked of pickedEntries) {
        score += compatibility(candidate, picked);
      }
      score /= Math.max(1, pickedEntries.length);

      // Bonus for matching key/bpm preferences
      if (key && candidate.key === key) score += 0.1;
      if (bpm && candidate.bpm && Math.abs(candidate.bpm - bpm) <= 10) score += 0.05;

      return { sample: candidate, score };
    });
    scored.sort((a, b) => b.score - a.score);

    const pick = scored[0].sample;
    slots[role] = pick.id;
    pickedEntries.push(pick);
  }

  return {
    id: `kit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: genre ? `${genre} Kit` : 'Auto Kit',
    genre: genre || null,
    key: key || null,
    bpm: bpm || null,
    slots,
    tags: ['auto-generated'],
    createdAt: new Date().toISOString(),
  };
}
