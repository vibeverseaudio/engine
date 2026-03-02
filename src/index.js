#!/usr/bin/env node

/**
 * Vibeverse - CLI Entry Point
 *
 * Commands:
 *   generate  - Generate a library of synthetic samples and catalog them
 *   compose   - Compose a song using the sample catalog
 *   catalog   - Show catalog contents
 *   demo      - Full pipeline: generate samples, compose, mix, export
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join, basename } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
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
import { resolveTrackEffects } from './genre-presets.js';
import { evaluateSong, formatReport } from './evaluation/song-evaluator.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');
const SAMPLES_DIR = join(PROJECT_ROOT, 'samples');
const OUTPUT_DIR = join(PROJECT_ROOT, 'output');

// ─── Generate Command ─────────────────────────────────────────

async function generateSamples() {
  console.log('\n=== Vibeverse: Generate ===\n');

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
    { name: 'kick_punchy', opts: { startFreq: 85, endFreq: 35, punch: 0.1, decay: 0.25 }, tags: ['punchy', 'tight'] },
    { name: 'kick_deep', opts: { startFreq: 60, endFreq: 25, decay: 0.5, punch: 0.04 }, tags: ['deep', 'sub'] },
    { name: 'kick_808', opts: { startFreq: 75, endFreq: 30, decay: 0.8, punch: 0.05 }, tags: ['808', 'trap', 'long'] },
    { name: 'kick_tight', opts: { startFreq: 70, endFreq: 30, decay: 0.22, punch: 0.05 }, tags: ['tight', 'short'] },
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
  console.log('\n=== Vibeverse: Compose ===\n');

  // Load or generate catalog
  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  if (catalog.samples.length === 0) {
    console.log('No samples in catalog. Generating first...');
    await generateSamples();
    await catalog.load();
  }

  const composerOpts = {
    key: opts.key || pick(NOTE_NAMES),
    bpm: opts.bpm || pick([85, 90, 100, 110, 120, 128, 140]),
    genre: opts.genre || pick(['pop', 'lofi', 'edm', 'hiphop', 'rock']),
    structure: opts.structure || 'simple',
    catalog,
  };

  // Auto-retry: if score < 50, retry up to 3 times, keep best
  const MAX_ATTEMPTS = 3;
  let bestArrangement = null;
  let bestScore = -1;
  let bestComposer = null;
  let attempts = 0;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const composer = new Composer(composerOpts);
    await composer.resolveSamples();
    const arrangement = composer.compose();
    const quickEval = evaluateSong(arrangement);
    const score = quickEval.summary.score;
    attempts++;

    if (score > bestScore) {
      bestScore = score;
      bestArrangement = arrangement;
      bestComposer = composer;
    }

    if (score >= 50) break;
    if (attempt < MAX_ATTEMPTS - 1) {
      console.log(`   Attempt ${attempt + 1}: score ${score}/100 (below threshold, retrying...)`);
    }
  }
  if (attempts > 1) {
    console.log(`   Best score after ${attempts} attempt(s): ${bestScore}/100`);
  }

  const composer = bestComposer;
  const arrangement = bestArrangement;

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

  // Evaluate song quality
  const evalResults = evaluateSong(arrangement, buildEvalBuffer(audio));
  console.log(`\n--- Evaluation (${evalResults.summary.score}/100) ---`);
  if (opts.showEvaluation) {
    console.log(formatReport(evalResults));
  } else {
    const { pass, warn, error } = evalResults.summary;
    console.log(`   ${pass} pass, ${warn} warn, ${error} error`);
  }

  console.log(`\n=== Done! ===`);
  console.log(`Full mix:  ${result.path}`);
  console.log(`Stems dir: ${stemsDir}`);
  console.log(`Duration:  ${result.duration}s`);
  console.log(`\nDAW Projects (pre-routed with stems):`);
  console.log(`  Reaper:  ${rppPath}`);
  console.log(`  Ableton: ${alsPath}`);

  return { mix: result, stems, arrangement, rpp: rppResult, als: alsResult, evaluation: evalResults };
}

// ─── Catalog Command ──────────────────────────────────────────

async function showCatalog() {
  console.log('\n=== Vibeverse: Catalog ===\n');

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
  console.log('║         Vibeverse - Full Demo Pipeline        ║');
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

// ─── Showcase Command ──────────────────────────────────────────

const SHOWCASE_DIR = join(PROJECT_ROOT, 'showcase');

function buildEvalBuffer(stereoAudio) {
  const left = stereoAudio?.left;
  const right = stereoAudio?.right;
  if (!(left instanceof Float32Array)) return null;
  if (!(right instanceof Float32Array) || right.length !== left.length) return left;
  const mono = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) {
    mono[i] = (left[i] + right[i]) * 0.5;
  }
  return mono;
}

async function demoShowcase() {
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║         Vibeverse - Showcase Generator          ║');
  console.log('╚═══════════════════════════════════════════════════════╝');

  // Step 1: Ensure sample library exists
  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();
  if (catalog.samples.length === 0) {
    console.log('\nGenerating sample library...');
    await generateSamples();
    await catalog.load();
  }

  // Step 2: Compose 6 showcase pieces
  const pieces = [
    { genre: 'lofi',   key: 'D',  bpm: 85  },
    { genre: 'edm',    key: 'A',  bpm: 128 },
    { genre: 'hiphop', key: 'G',  bpm: 90  },
    { genre: 'pop',    key: 'C',  bpm: 120 },
    { genre: 'trap',   key: 'F',  bpm: 140 },
    { genre: 'jazz',   key: 'Bb', bpm: 100 },
  ];

  const results = [];

  for (const piece of pieces) {
    console.log(`\nComposing: ${piece.genre} in ${piece.key} at ${piece.bpm} BPM...`);

    const composer = new Composer({
      key: piece.key,
      bpm: piece.bpm,
      genre: piece.genre,
      structure: piece.genre === 'edm' ? 'edm' : piece.genre === 'lofi' ? 'lofi' : 'simple',
      humanize: true,
      useMarkov: true,
      catalog,
    });

    await composer.resolveSamples();
    const arrangement = composer.compose();

    const mixer = new Mixer({
      sampleRate: arrangement.sampleRate,
      genre: piece.genre,
      trackEffects: resolveTrackEffects(piece.genre, {}),
    });
    const audio = mixer.render(arrangement);

    const filename = `${piece.genre}_${piece.key}_${piece.bpm}bpm`;

    // Export WAV
    const mixPath = join(SHOWCASE_DIR, `${filename}.wav`);
    const result = await mixer.exportWav(audio, mixPath);

    // Export stems
    const stemsDir = join(SHOWCASE_DIR, `${filename}_stems`);
    const stems = await mixer.exportStems(arrangement, stemsDir);

    // DAW projects
    const dawOpts = {
      stems,
      bpm: piece.bpm,
      sampleRate: SAMPLE_RATE,
      duration: result.duration,
      key: piece.key,
      genre: piece.genre,
    };

    await generateReaperProject({ ...dawOpts, projectPath: join(SHOWCASE_DIR, `${filename}.rpp`) });
    await generateAbletonProject({ ...dawOpts, projectPath: join(SHOWCASE_DIR, `${filename}.als`) });

    // Write lineage file
    const lineage = composer.getLineage();
    const lineageLines = [
      `${piece.genre.toUpperCase()} — ${piece.key} @ ${piece.bpm} BPM`,
      `Duration: ${result.duration.toFixed(1)}s`,
      `Structure: ${lineage.structure.join(' → ')}`,
      `Drum pattern: ${lineage.drumPattern}`,
      '',
      '── Samples ──',
    ];
    for (const [track, info] of Object.entries(lineage.samples)) {
      lineageLines.push(`  ${track}: ${info.name}`);
      lineageLines.push(`    type=${info.type}, key=${info.key || '?'}, source=${info.source}`);
      if (info.tags.length) lineageLines.push(`    tags: ${info.tags.join(', ')}`);
      lineageLines.push(`    file: ${info.filePath}`);
    }
    lineageLines.push('');
    lineageLines.push('── Progressions ──');
    for (const [section, prog] of Object.entries(lineage.progressions)) {
      lineageLines.push(`  ${section} [${prog.emotion}] "${prog.name}"`);
      lineageLines.push(`    ${prog.chords.join(' → ')}`);
    }
    lineageLines.push('');
    lineageLines.push('── Synthesis ──');
    lineageLines.push(`  Melody: ${lineage.melodyEngine}`);
    lineageLines.push(`  Arp: ${lineage.arpEngine}`);

    // Evaluate song quality
    const evalResults = evaluateSong(arrangement, buildEvalBuffer(audio));
    lineageLines.push('');
    lineageLines.push('── Evaluation ──');
    lineageLines.push(formatReport(evalResults));
    lineageLines.push('');

    const { writeFile: writeLineage } = await import('fs/promises');
    await writeLineage(join(SHOWCASE_DIR, `${filename}.txt`), lineageLines.join('\n'));

    results.push({ ...piece, duration: result.duration, filename, score: evalResults.summary.score });
  }

  // Step 3: Generate showcase README
  const readmeLines = [
    '# Vibeverse - Showcase',
    '',
    'Auto-generated compositions demonstrating genre-aware effects and synthesis.',
    '',
    '| Genre | Key | BPM | Duration | Score | Files |',
    '|-------|-----|-----|----------|-------|-------|',
  ];

  for (const r of results) {
    readmeLines.push(
      `| ${r.genre} | ${r.key} | ${r.bpm} | ${r.duration}s | ${r.score}/100 | ${r.filename}.wav, .rpp, .als |`
    );
  }

  readmeLines.push('', 'Generated with `npm run demo:showcase`', '');

  const { writeFile: writeF } = await import('fs/promises');
  await writeF(join(SHOWCASE_DIR, 'README.md'), readmeLines.join('\n'));

  console.log(`\nShowcase generated: ${SHOWCASE_DIR}`);
  console.log(`${results.length} compositions with WAV + stems + DAW projects`);
}

// ─── Pack Create Command ──────────────────────────────────────

async function packCreate(sourceDir) {
  if (!sourceDir) {
    console.error('Usage: node src/index.js pack-create <directory>');
    process.exit(1);
  }

  console.log(`\n=== Pack Create: ${sourceDir} ===\n`);

  const { readdir: readdirPack, stat: statPack, readFile: readFilePack, writeFile: writeFilePack } = await import('fs/promises');
  const { decodeWav } = await import('./utils/wav-reader.js');
  const { extractFeatures } = await import('./analysis/audio-features.js');
  const { detectKey } = await import('./analysis/key-detector.js');
  const { detectBpm } = await import('./analysis/bpm-detector.js');
  const { parseFilename } = await import('./import/filename-parser.js');

  const entries = [];
  let errors = 0;

  // Recursive scan
  async function scanDir(dir) {
    const items = await readdirPack(dir);
    for (const item of items) {
      const fullPath = join(dir, item);
      const s = await statPack(fullPath);
      if (s.isDirectory()) {
        await scanDir(fullPath);
      } else if (item.toLowerCase().endsWith('.wav')) {
        try {
          const buffer = await readFilePack(fullPath);
          const { samples, sampleRate } = decodeWav(buffer);

          // Extract features
          const features = extractFeatures(samples, sampleRate);

          // Detect key and BPM
          let key = null;
          let bpm = null;
          try { key = detectKey(samples, sampleRate)?.key || null; } catch { /* ignore */ }
          try {
            const bpmResult = detectBpm(samples, sampleRate);
            bpm = bpmResult?.bpm || null;
          } catch { /* ignore */ }

          // Parse filename for metadata hints
          const parsed = parseFilename(fullPath);

          entries.push({
            path: fullPath,
            name: item.replace('.wav', ''),
            type: parsed.type || features.classification || 'unknown',
            key: parsed.key || key,
            bpm: parsed.bpm || bpm,
            tags: parsed.tags || [],
            duration: samples.length / sampleRate,
            features: {
              rms: features.rms,
              peak: features.peak,
              spectralCentroid: features.spectralCentroid,
              zeroCrossingRate: features.zeroCrossingRate,
            },
          });

          if (entries.length % 20 === 0) {
            console.log(`  Processed ${entries.length} files...`);
          }
        } catch (err) {
          console.warn(`  Error: ${item}: ${err.message}`);
          errors++;
        }
      }
    }
  }

  await scanDir(sourceDir);

  // Write catalog
  const catalogPath = join(sourceDir, 'pack-catalog.json');
  await writeFilePack(catalogPath, JSON.stringify({
    name: basename(sourceDir),
    created: new Date().toISOString(),
    totalSamples: entries.length,
    entries,
  }, null, 2));

  console.log(`\nDone: ${entries.length} samples cataloged, ${errors} errors`);
  console.log(`Catalog: ${catalogPath}`);
}

// ─── CLI Router ───────────────────────────────────────────────

export async function runCli(argv = process.argv) {
  const command = argv[2] || 'help';

  switch (command) {
    case 'generate':
      await generateSamples();
      return;
    case 'compose': {
      const composeArgs = argv.slice(3).filter(a => !a.startsWith('--'));
      const showEval = argv.includes('--evaluate');
      await composeSong({
        key: composeArgs[0],
        bpm: composeArgs[1] ? parseInt(composeArgs[1]) : undefined,
        genre: composeArgs[2],
        showEvaluation: showEval,
      });
      return;
    }
    case 'catalog':
      await showCatalog();
      return;
    case 'demo':
      await demo();
      return;
    case 'import':
      await importSamples(argv[3]);
      return;
    case 'import-logic':
      await importSamples(LOGIC_QUICKSAMPLER);
      return;
    case 'stem-import': {
      const { importStems } = await import('./stem-engine/stem-importer.js');
      const stemSrc = argv[3];
      if (!stemSrc) {
        throw new Error('Usage: node src/index.js stem-import <directory>');
      }
      await importStems(stemSrc, { catalogDir: SAMPLES_DIR });
      return;
    }
    case 'reanalyze':
      await reanalyze();
      return;
    case 'demo:showcase':
      await demoShowcase();
      return;
    case 'pack-create':
      await packCreate(argv[3]);
      return;
    case 'ui': {
      const { startServer } = await import('./web/server.js');
      const port = argv[3] ? parseInt(argv[3]) : 3000;
      startServer(port);
      return;
    }
    case 'help':
    default:
      console.log('Vibeverse - Commands:');
      console.log('  npm run generate          Generate sample library');
      console.log('  npm run compose           Compose a song');
      console.log('  npm run catalog           Show catalog contents');
      console.log('  npm run demo              Full demo pipeline');
      console.log('  npm run demo:showcase     Generate 6 genre showcase compositions');
      console.log('  npm run import            Import samples from Google Drive');
      console.log('  npm run import:logic      Import Logic Pro Quicksampler samples');
      console.log('  npm run ui               Start web UI');
      console.log('  npm run stem-import      Import and slice stems');
      console.log('  npm run pack-create      Create pack-catalog.json from WAV directory');
      console.log('  node src/index.js reanalyze  Re-extract audio features for all catalog entries');
      console.log('');
      console.log('  node src/index.js compose [key] [bpm] [genre]');
      console.log('  node src/index.js import [directory]');
      console.log('  node src/index.js stem-import <directory>');
      console.log('  node src/index.js pack-create <directory>');
      console.log('  Example: node src/index.js compose C 120 lofi');
  }
}

const executedPath = process.argv[1]
  ? pathToFileURL(process.argv[1]).href
  : '';

if (executedPath === import.meta.url) {
  runCli(process.argv).catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
