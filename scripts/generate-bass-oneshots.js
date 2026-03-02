#!/usr/bin/env node
/**
 * Generate one-shot bass samples and add them to the catalog.
 */
import { generateBass, SAMPLE_RATE } from '../src/generator.js';
import { WavWriter } from '../src/utils/wav-writer.js';
import { writeFile, readFile, mkdir } from 'fs/promises';
import { join } from 'path';

const OUTPUT_DIR = join(import.meta.dirname, '..', 'samples', 'generated_oneshots');
const CATALOG_PATH = join(import.meta.dirname, '..', 'samples', 'catalog.json');

const BASS_VARIANTS = [
  { name: 'bass_sub_C', note: 'C2', type: 'sub', duration: 0.6, gain: 0.8 },
  { name: 'bass_sub_deep_C', note: 'C1', type: 'sub', duration: 0.8, gain: 0.8 },
  { name: 'bass_reese_C', note: 'C2', type: 'reese', duration: 0.5, gain: 0.7 },
  { name: 'bass_pluck_C', note: 'C2', type: 'pluck', duration: 0.4, gain: 0.8 },
  { name: 'bass_acid_C', note: 'C2', type: 'acid', duration: 0.5, gain: 0.7 },
  { name: 'bass_sub_E', note: 'E2', type: 'sub', duration: 0.6, gain: 0.8 },
  { name: 'bass_reese_E', note: 'E2', type: 'reese', duration: 0.5, gain: 0.7 },
  { name: 'bass_sub_G', note: 'G2', type: 'sub', duration: 0.6, gain: 0.8 },
];

async function main() {
  await mkdir(OUTPUT_DIR, { recursive: true });

  // Read existing catalog
  const catalogRaw = await readFile(CATALOG_PATH, 'utf8');
  const catalog = JSON.parse(catalogRaw);

  // Find next available numeric ID
  let nextId = 355;
  for (const entry of catalog) {
    const numId = parseInt(entry.id, 10);
    if (!isNaN(numId) && numId >= nextId) nextId = numId + 1;
  }

  const newEntries = [];

  for (const variant of BASS_VARIANTS) {
    const audio = generateBass(variant.note, {
      duration: variant.duration,
      type: variant.type,
      gain: variant.gain,
    });

    const filePath = join(OUTPUT_DIR, `${variant.name}.wav`);
    const writer = new WavWriter(SAMPLE_RATE, 1, 16);
    const wavData = writer.encode(audio);
    await writeFile(filePath, wavData);

    const noteMatch = variant.note.match(/^([A-G][#b]?)/);
    const key = noteMatch ? noteMatch[1] : null;

    const entry = {
      id: String(nextId++),
      name: variant.name,
      filePath,
      type: 'bass',
      key,
      bpm: null,
      tags: ['one-shot', 'generated', variant.type],
      source: 'generated',
      classification: 'one-shot',
      addedAt: new Date().toISOString(),
    };

    newEntries.push(entry);
    console.log(`  Generated: ${variant.name} (${variant.type}, ${variant.note}, ${variant.duration}s)`);
  }

  // Add to catalog
  catalog.push(...newEntries);
  await writeFile(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n');
  console.log(`\nAdded ${newEntries.length} bass one-shots to catalog (IDs ${newEntries[0].id}-${newEntries[newEntries.length - 1].id})`);
}

main().catch(err => { console.error(err); process.exit(1); });
