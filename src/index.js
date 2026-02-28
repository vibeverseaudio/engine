#!/usr/bin/env node

/**
 * AI Music Samples - CLI Entry Point
 *
 * Commands:
 *   generate  - Generate a library of synthetic samples and catalog them
 *   compose   - Compose a song using the sample catalog
 *   catalog   - Show catalog contents
 *   demo      - Full pipeline: generate samples, compose, mix, export
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

import { SampleCatalog } from './catalog.js';
import { Composer } from './composer.js';
import { Mixer } from './mixer.js';
import { WavWriter } from './utils/wav-writer.js';
import {
  generateKick, generateSnare, generateHiHat, generateClap,
  generateBass, generateSynth, generatePad,
  SAMPLE_RATE,
} from './generator.js';
import { NOTE_NAMES, getChord, pick } from './utils/music-theory.js';
import { generateReaperProject } from './exporters/reaper-project.js';
import { generateAbletonProject } from './exporters/ableton-project.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const SAMPLES_DIR = join(PROJECT_ROOT, 'samples');
const OUTPUT_DIR = join(PROJECT_ROOT, 'output');

// ─── Generate Command ─────────────────────────────────────────

async function generateSamples() {
  console.log('\n=== AI Music Samples: Generate ===\n');

  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  const writer = new WavWriter(SAMPLE_RATE, 1); // Mono samples

  async function saveSample(audio, name, metadata) {
    const subdir = join(SAMPLES_DIR, metadata.type);
    await mkdir(subdir, { recursive: true });
    const filePath = join(subdir, `${name}.wav`);
    const wavBuffer = writer.encode(audio);
    await writeFile(filePath, wavBuffer);

    catalog.add({
      ...metadata,
      name,
      filePath,
      duration: audio.length / SAMPLE_RATE,
      audioData: audio,
    });

    return filePath;
  }

  // ── Drum samples ──────────────────────────────────────────
  console.log('Generating drum samples...');

  // Kicks
  const kickVariants = [
    { name: 'kick_punchy', opts: { startFreq: 180, endFreq: 40, punch: 0.4 }, tags: ['punchy', 'tight'] },
    { name: 'kick_deep', opts: { startFreq: 120, endFreq: 30, decay: 0.5 }, tags: ['deep', 'sub'] },
    { name: 'kick_808', opts: { startFreq: 200, endFreq: 35, decay: 0.8 }, tags: ['808', 'trap', 'long'] },
    { name: 'kick_tight', opts: { startFreq: 160, endFreq: 50, decay: 0.15 }, tags: ['tight', 'short'] },
  ];
  for (const v of kickVariants) {
    const audio = generateKick(v.opts);
    await saveSample(audio, v.name, { type: 'kick', tags: v.tags });
    console.log(`  ✓ ${v.name}`);
  }

  // Snares
  const snareVariants = [
    { name: 'snare_crack', opts: { toneFreq: 250 }, tags: ['crack', 'bright'] },
    { name: 'snare_fat', opts: { toneFreq: 180, duration: 0.4 }, tags: ['fat', 'heavy'] },
    { name: 'snare_tight', opts: { toneFreq: 220, duration: 0.15 }, tags: ['tight', 'short'] },
  ];
  for (const v of snareVariants) {
    const audio = generateSnare(v.opts);
    await saveSample(audio, v.name, { type: 'snare', tags: v.tags });
    console.log(`  ✓ ${v.name}`);
  }

  // Hi-hats
  const hihatVariants = [
    { name: 'hihat_closed', opts: { open: false }, tags: ['closed', 'tight'] },
    { name: 'hihat_open', opts: { open: true }, tags: ['open', 'sustain'] },
    { name: 'hihat_short', opts: { open: false, duration: 0.05 }, tags: ['closed', 'short'] },
  ];
  for (const v of hihatVariants) {
    const audio = generateHiHat(v.opts);
    await saveSample(audio, v.name, { type: 'hihat', tags: v.tags });
    console.log(`  ✓ ${v.name}`);
  }

  // Claps
  const clapAudio = generateClap();
  await saveSample(clapAudio, 'clap_basic', { type: 'clap', tags: ['basic'] });
  console.log('  ✓ clap_basic');

  // ── Bass samples ──────────────────────────────────────────
  console.log('\nGenerating bass samples...');

  const bassTypes = ['sub', 'pluck', 'reese', 'acid'];
  const bassKeys = ['C', 'D', 'E', 'F', 'G', 'A'];

  for (const bassType of bassTypes) {
    for (const key of bassKeys) {
      const note = `${key}2`;
      const audio = generateBass(note, {
        type: bassType,
        duration: 1.0,
      });
      const name = `bass_${bassType}_${key}`;
      await saveSample(audio, name, {
        type: 'bass',
        key,
        tags: [bassType, 'bass'],
      });
      console.log(`  ✓ ${name}`);
    }
  }

  // ── Synth samples ─────────────────────────────────────────
  console.log('\nGenerating synth samples...');

  const synthWaveforms = ['sawtooth', 'square', 'triangle'];
  const synthKeys = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

  for (const waveform of synthWaveforms) {
    for (const key of synthKeys) {
      const note = `${key}4`;
      const audio = generateSynth(note, {
        waveform,
        duration: 1.0,
        gain: 0.5,
      });
      const name = `synth_${waveform}_${key}`;
      await saveSample(audio, name, {
        type: 'synth',
        key,
        tags: [waveform, 'lead'],
      });
      console.log(`  ✓ ${name}`);
    }
  }

  // ── Pad samples ───────────────────────────────────────────
  console.log('\nGenerating pad samples...');

  const padKeys = ['C', 'D', 'F', 'G', 'A'];
  for (const key of padKeys) {
    const chordNotes = getChord(key, 'major', 4);
    const audio = generatePad(chordNotes, { duration: 3.0 });
    const name = `pad_major_${key}`;
    await saveSample(audio, name, {
      type: 'pad',
      key,
      tags: ['major', 'warm', 'lush'],
    });
    console.log(`  ✓ ${name}`);

    const minorNotes = getChord(key, 'minor', 4);
    const minorAudio = generatePad(minorNotes, { duration: 3.0 });
    const minorName = `pad_minor_${key}`;
    await saveSample(minorAudio, minorName, {
      type: 'pad',
      key,
      tags: ['minor', 'dark', 'moody'],
    });
    console.log(`  ✓ ${minorName}`);
  }

  // Save catalog
  await catalog.save();

  const summary = catalog.summary();
  console.log(`\n=== Catalog Summary ===`);
  console.log(`Total samples: ${summary.totalSamples}`);
  console.log('By type:', summary.byType);
  console.log('Keys:', Object.keys(summary.byKey).join(', '));
  console.log(`\nSamples saved to: ${SAMPLES_DIR}`);
  console.log(`Catalog saved to: ${catalog.indexPath}`);

  return catalog;
}

// ─── Compose Command ──────────────────────────────────────────

async function composeSong(opts = {}) {
  console.log('\n=== AI Music Samples: Compose ===\n');

  // Load or generate catalog
  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  if (catalog.samples.length === 0) {
    console.log('No samples in catalog. Generating first...');
    await generateSamples();
    await catalog.load();
  }

  // Create composer
  const composer = new Composer({
    key: opts.key || pick(NOTE_NAMES),
    bpm: opts.bpm || pick([85, 90, 100, 110, 120, 128, 140]),
    genre: opts.genre || pick(['pop', 'lofi', 'edm', 'hiphop', 'rock']),
    structure: opts.structure || 'simple',
    catalog,
  });

  // Load catalog samples
  await composer.resolveSamples();

  // Compose the arrangement
  const arrangement = composer.compose();

  // Mix it down
  console.log('\n--- Mixing ---');
  const mixer = new Mixer({ sampleRate: arrangement.sampleRate });
  const audio = mixer.render(arrangement);

  // Export
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `${composer.genre}_${composer.key}_${composer.bpm}bpm_${timestamp}`;

  // Export full mix
  const mixPath = join(OUTPUT_DIR, `${filename}.wav`);
  const result = await mixer.exportWav(audio, mixPath);

  // Export stems for DAW import
  console.log('\n--- Exporting Stems ---');
  const stemsDir = join(OUTPUT_DIR, `${filename}_stems`);
  const stems = await mixer.exportStems(arrangement, stemsDir);

  // Generate DAW project files
  console.log('\n--- Generating DAW Project Files ---');

  const rppPath = join(OUTPUT_DIR, `${filename}.rpp`);
  const alsPath = join(OUTPUT_DIR, `${filename}.als`);

  const dawOpts = {
    stems,
    bpm: composer.bpm,
    sampleRate: SAMPLE_RATE,
    duration: result.duration,
    key: composer.key,
    genre: composer.genre,
  };

  const rppResult = await generateReaperProject({ ...dawOpts, projectPath: rppPath });
  console.log(`   Reaper project: ${rppResult.path} (${rppResult.tracks} tracks)`);

  const alsResult = await generateAbletonProject({ ...dawOpts, projectPath: alsPath });
  console.log(`   Ableton project: ${alsResult.path} (${alsResult.tracks} tracks)`);

  console.log(`\n=== Done! ===`);
  console.log(`Full mix:  ${result.path}`);
  console.log(`Stems dir: ${stemsDir}`);
  console.log(`Duration:  ${result.duration}s`);
  console.log(`\nDAW Projects (pre-routed with stems):`);
  console.log(`  Reaper:  ${rppPath}`);
  console.log(`  Ableton: ${alsPath}`);

  return { mix: result, stems, arrangement, rpp: rppResult, als: alsResult };
}

// ─── Catalog Command ──────────────────────────────────────────

async function showCatalog() {
  console.log('\n=== AI Music Samples: Catalog ===\n');

  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  if (catalog.samples.length === 0) {
    console.log('Catalog is empty. Run "npm run generate" first.');
    return;
  }

  const summary = catalog.summary();
  console.log(`Total samples: ${summary.totalSamples}\n`);

  console.log('By instrument type:');
  for (const [type, count] of Object.entries(summary.byType)) {
    console.log(`  ${type}: ${count} samples`);
  }

  console.log('\nBy key:');
  for (const [key, count] of Object.entries(summary.byKey)) {
    console.log(`  ${key}: ${count} samples`);
  }

  console.log('\nBPM values:', summary.bpmValues.length > 0 ? summary.bpmValues.join(', ') : 'N/A (one-shot samples)');

  console.log('\nAll tags:', catalog.getUniqueValues('tags').join(', '));
}

// ─── Demo Command ─────────────────────────────────────────────

async function demo() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║         AI Music Samples - Full Demo Pipeline        ║');
  console.log('╚═══════════════════════════════════════════════════════╝');

  // Step 1: Generate sample library
  console.log('\n📦 STEP 1: Generating sample library...');
  await generateSamples();

  // Step 2: Compose a few different songs to show variety
  const genres = ['lofi', 'edm', 'hiphop'];
  for (const genre of genres) {
    console.log(`\n🎼 STEP 2: Composing ${genre} track...`);
    await composeSong({
      genre,
      structure: genre === 'edm' ? 'edm' : 'simple',
    });
  }

  console.log('\n╔═══════════════════════════════════════════════════════╗');
  console.log('║                    Demo Complete!                     ║');
  console.log('║                                                       ║');
  console.log('║  Check the output/ directory for:                     ║');
  console.log('║  - Full WAV mixes (drag into any DAW)                 ║');
  console.log('║  - Stem folders (individual tracks for DAW mixing)    ║');
  console.log('║  - .rpp files (open directly in Reaper)               ║');
  console.log('║  - .als files (open directly in Ableton Live)         ║');
  console.log('║                                                       ║');
  console.log('║  Check the samples/ directory for:                    ║');
  console.log('║  - Cataloged samples organized by instrument type     ║');
  console.log('║  - catalog.json with full metadata                    ║');
  console.log('║                                                       ║');
  console.log('║  Start the Web UI:                                    ║');
  console.log('║  - npm run ui                                         ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
}

// ─── Import Command ──────────────────────────────────────────

const GOOGLE_DRIVE_SAMPLES = '/Users/brian/bcrumrin@gmail.com - Google Drive/My Drive/Music/Samples';
const LOGIC_QUICKSAMPLER = '/Library/Application Support/Logic/Samples/Quicksampler';

async function importSamples(sourceDir) {
  const { bulkImport } = await import('./import/bulk-importer.js');
  const dir = sourceDir || GOOGLE_DRIVE_SAMPLES;
  await bulkImport(dir, { catalogDir: SAMPLES_DIR });
}

// ─── Reanalyze Command ────────────────────────────────────────

async function reanalyze() {
  const { extractFeatures } = await import('./analysis/audio-features.js');
  const { decodeWav } = await import('./utils/wav-reader.js');

  console.log('\n=== Reanalyze: Updating feature vectors ===\n');

  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (const sample of catalog.samples) {
    if (!sample.filePath) { skipped++; continue; }

    try {
      const buffer = await readFile(sample.filePath);
      const { samples: audioData, sampleRate } = decodeWav(buffer);
      const features = extractFeatures(audioData, sampleRate);

      // Keep only the feature dimensions, not classification/duration (stored separately)
      delete features.classification;
      delete features.duration;
      catalog.updateFeatures(sample.id, features);
      updated++;

      if (updated % 50 === 0) {
        console.log(`  Processed ${updated} samples...`);
      }
    } catch (err) {
      console.warn(`  Warning: Failed to analyze ${sample.name}: ${err.message}`);
      errors++;
    }
  }

  await catalog.save();

  console.log(`\nDone: ${updated} updated, ${skipped} skipped, ${errors} errors`);
  console.log(`Catalog saved to: ${catalog.indexPath}`);
}

// ─── CLI Router ───────────────────────────────────────────────

const command = process.argv[2] || 'demo';

switch (command) {
  case 'generate':
    generateSamples().catch(console.error);
    break;
  case 'compose':
    composeSong({
      key: process.argv[3],
      bpm: process.argv[4] ? parseInt(process.argv[4]) : undefined,
      genre: process.argv[5],
    }).catch(console.error);
    break;
  case 'catalog':
    showCatalog().catch(console.error);
    break;
  case 'demo':
    demo().catch(console.error);
    break;
  case 'import':
    importSamples(process.argv[3]).catch(console.error);
    break;
  case 'import-logic':
    importSamples(LOGIC_QUICKSAMPLER).catch(console.error);
    break;
  case 'stem-import': {
    const { importStems } = await import('./stem-engine/stem-importer.js');
    const stemSrc = process.argv[3];
    if (!stemSrc) {
      console.error('Usage: node src/index.js stem-import <directory>');
      process.exit(1);
    }
    await importStems(stemSrc, { catalogDir: SAMPLES_DIR });
    break;
  }
  case 'reanalyze':
    reanalyze().catch(console.error);
    break;
  case 'ui': {
    const { startServer } = await import('./web/server.js');
    const port = process.argv[3] ? parseInt(process.argv[3]) : 3000;
    startServer(port);
    break;
  }
  default:
    console.log('AI Music Samples - Commands:');
    console.log('  npm run generate          Generate sample library');
    console.log('  npm run compose           Compose a song');
    console.log('  npm run catalog           Show catalog contents');
    console.log('  npm run demo              Full demo pipeline');
    console.log('  npm run import            Import samples from Google Drive');
    console.log('  npm run import:logic      Import Logic Pro Quicksampler samples');
    console.log('  npm run ui               Start web UI');
    console.log('  npm run stem-import      Import and slice stems');
    console.log('  node src/index.js reanalyze  Re-extract audio features for all catalog entries');
    console.log('');
    console.log('  node src/index.js compose [key] [bpm] [genre]');
    console.log('  node src/index.js import [directory]');
    console.log('  node src/index.js stem-import <directory>');
    console.log('  Example: node src/index.js compose C 120 lofi');
}
