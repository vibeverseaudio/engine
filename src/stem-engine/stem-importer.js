/**
 * Stem importer — orchestrates the stem processing pipeline.
 * Scans a directory for audio stems, slices them, classifies slices,
 * analyzes arrangement patterns, and catalogs everything.
 */

import { readdir, readFile } from 'fs/promises';
import { join, extname, basename } from 'path';

import { decodeWav } from '../utils/wav-reader.js';
import { decodeAiff } from '../utils/aiff-reader.js';
import { detectOnsets, sliceStem, exportSlices } from './slicer.js';
import { classifySlice } from './classifier.js';
import { analyzeArrangement } from './pattern-learner.js';
import { analyzeAudio } from '../analysis/audio-analyzer.js';
import { parseFilename } from '../import/filename-parser.js';
import { SampleCatalog } from '../catalog.js';

const SUPPORTED_EXTENSIONS = new Set(['.wav', '.aif', '.aiff']);

/**
 * Decode an audio file into samples.
 * @param {string} filePath
 * @returns {Promise<{ sampleRate: number, samples: Float32Array } | null>}
 */
async function decodeFile(filePath) {
  const ext = extname(filePath).toLowerCase();
  const buffer = await readFile(filePath);

  if (ext === '.wav') {
    return decodeWav(buffer);
  } else if (ext === '.aif' || ext === '.aiff') {
    return decodeAiff(buffer);
  }

  return null;
}

/**
 * Find audio files in a directory (non-recursive, stems are usually flat).
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
async function findStemFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        files.push(join(dir, entry.name));
      }
    } else if (entry.isDirectory()) {
      // Check one level deep for stems in subdirectories
      try {
        const subEntries = await readdir(join(dir, entry.name), { withFileTypes: true });
        for (const subEntry of subEntries) {
          if (subEntry.isFile()) {
            const ext = extname(subEntry.name).toLowerCase();
            if (SUPPORTED_EXTENSIONS.has(ext)) {
              files.push(join(dir, entry.name, subEntry.name));
            }
          }
        }
      } catch { /* skip unreadable subdirs */ }
    }
  }

  return files;
}

/**
 * Import and process stems from a directory.
 * @param {string} stemDir - Directory containing stem audio files
 * @param {object} opts
 * @param {string} opts.catalogDir - Where to save the catalog
 * @param {number} opts.sensitivity - Onset detection sensitivity 0-1 (default 0.5)
 * @param {boolean} opts.exportFiles - Whether to export slice WAVs (default true)
 * @param {string} opts.outputDir - Where to export slice WAVs (default stemDir/slices)
 * @returns {Promise<{ slices: object[], arrangement: object|null, catalogEntries: number }>}
 */
export async function importStems(stemDir, {
  catalogDir,
  sensitivity = 0.5,
  exportFiles = true,
  outputDir,
} = {}) {
  console.log(`\n=== Stem Import: ${stemDir} ===\n`);

  // Find stem files
  const stemFiles = await findStemFiles(stemDir);
  if (stemFiles.length === 0) {
    console.log('No audio files found in directory.');
    return { slices: [], arrangement: null, catalogEntries: 0 };
  }

  console.log(`Found ${stemFiles.length} stem file(s):`);
  for (const f of stemFiles) {
    console.log(`  ${basename(f)}`);
  }

  // Load and decode all stems
  const stems = [];
  const allSlices = [];
  let totalSliceCount = 0;

  for (const filePath of stemFiles) {
    const name = basename(filePath).replace(/\.(wav|aif|aiff)$/i, '');
    const filenameMeta = parseFilename(filePath);

    console.log(`\nProcessing: ${name}`);

    let decoded;
    try {
      decoded = await decodeFile(filePath);
      if (!decoded) {
        console.warn(`  Skipped: unsupported format`);
        continue;
      }
    } catch (err) {
      console.warn(`  Skipped: ${err.message}`);
      continue;
    }

    const { samples, sampleRate } = decoded;
    console.log(`  Duration: ${(samples.length / sampleRate).toFixed(1)}s, ${sampleRate}Hz`);

    // Analyze the full stem
    let analysis = {};
    try {
      analysis = analyzeAudio(samples, sampleRate, { type: filenameMeta.type });
    } catch (err) {
      console.warn(`  Analysis failed: ${err.message}`);
    }

    const stemType = filenameMeta.type || guessTypeFromName(name);
    stems.push({
      name,
      audio: samples,
      sampleRate,
      type: stemType,
      key: filenameMeta.key || analysis.key,
      bpm: filenameMeta.bpm || analysis.bpm,
    });

    // Configure slicing based on stem type
    const isDrum = ['drums', 'percussion', 'kick', 'snare', 'hihat'].includes(stemType);
    const minGap = isDrum ? 0.05 : 0.2;

    // Detect onsets and slice
    const onsets = detectOnsets(samples, sampleRate, { sensitivity, minGap });
    console.log(`  Onsets detected: ${onsets.length}`);

    if (onsets.length === 0) {
      console.log(`  No onsets found, skipping slicing`);
      continue;
    }

    const slices = sliceStem(samples, sampleRate, onsets);
    console.log(`  Slices extracted: ${slices.length}`);

    // Classify each slice
    for (const slice of slices) {
      const classification = classifySlice(slice.audio, sampleRate);
      slice.type = classification.type;
      slice.subtype = classification.subtype;
      slice.confidence = classification.confidence;
      slice.stemSource = name;
      slice.stemType = stemType;
      slice.stemKey = filenameMeta.key || analysis.key;
      slice.stemBpm = filenameMeta.bpm || analysis.bpm;
      slice.sampleRate = sampleRate;
    }

    // Filter out silence and very low confidence
    const validSlices = slices.filter(s => s.type !== 'silence');
    allSlices.push(...validSlices);

    // Log classification summary
    const typeCounts = {};
    for (const s of validSlices) {
      typeCounts[s.type] = (typeCounts[s.type] || 0) + 1;
    }
    console.log(`  Classifications: ${Object.entries(typeCounts).map(([t, c]) => `${t}:${c}`).join(', ')}`);

    // Export slices as WAV files
    if (exportFiles && validSlices.length > 0) {
      const sliceOutputDir = outputDir || join(stemDir, 'slices');
      const paths = await exportSlices(validSlices, sliceOutputDir, name, sampleRate);
      console.log(`  Exported ${paths.length} slices to ${sliceOutputDir}`);
    }

    totalSliceCount += validSlices.length;
  }

  // Analyze arrangement if multiple stems
  let arrangement = null;
  if (stems.length > 1) {
    console.log(`\n--- Arrangement Analysis (${stems.length} stems) ---`);
    const sampleRate = stems[0].sampleRate;
    arrangement = analyzeArrangement(stems, sampleRate);
    console.log(`  BPM: ${arrangement.bpm}`);
    console.log(`  Key: ${arrangement.key}`);
    console.log(`  Total bars: ${arrangement.totalBars}`);
    console.log(`  Sections: ${arrangement.sections.length}`);
    for (const section of arrangement.sections) {
      console.log(`    ${section.type}: bars ${section.startBar}-${section.endBar} [${section.activeStems.join(', ')}]`);
    }
    console.log(`  Co-occurrence:`);
    for (const [pair, rate] of Object.entries(arrangement.instrumentPairs)) {
      if (rate > 0) {
        console.log(`    ${pair}: ${(rate * 100).toFixed(0)}%`);
      }
    }
  }

  // Catalog all slices
  let catalogEntries = 0;
  if (catalogDir && allSlices.length > 0) {
    const catalog = new SampleCatalog(catalogDir);
    await catalog.load();

    const sliceOutputDir = outputDir || join(stemDir, 'slices');

    for (let i = 0; i < allSlices.length; i++) {
      const slice = allSlices[i];
      const typeSuffix = slice.type || 'slice';
      const filename = `${slice.stemSource}_${String(i).padStart(3, '0')}_${typeSuffix}.wav`;
      const filePath = join(sliceOutputDir, filename);

      catalog.add({
        name: filename.replace('.wav', ''),
        type: slice.type === 'silence' ? 'unknown' : slice.type,
        key: slice.stemKey || null,
        bpm: slice.stemBpm || null,
        tags: [
          'stem-slice',
          slice.type,
          slice.subtype,
          slice.duration < 0.5 ? 'one-shot' : 'loop',
        ].filter(Boolean),
        duration: slice.duration,
        source: 'stem-slice',
        filePath,
        stemSource: slice.stemSource,
        classification: slice.duration < 0.5 ? 'one-shot' : 'loop',
      });
      catalogEntries++;
    }

    await catalog.save();
    console.log(`\nCataloged ${catalogEntries} slices`);
  }

  console.log(`\n=== Stem Import Complete ===`);
  console.log(`  Stems processed: ${stems.length}`);
  console.log(`  Total slices: ${totalSliceCount}`);
  if (arrangement) {
    console.log(`  Arrangement: ${arrangement.sections.length} sections detected`);
  }

  return { slices: allSlices, arrangement, catalogEntries };
}

/**
 * Guess stem type from common naming conventions.
 */
function guessTypeFromName(name) {
  const lower = name.toLowerCase();
  if (/drum|beat|perc/i.test(lower)) return 'drums';
  if (/bass|sub|808/i.test(lower)) return 'bass';
  if (/vocal|voice|vox/i.test(lower)) return 'vocal';
  if (/guitar|gtr/i.test(lower)) return 'guitar';
  if (/piano|keys|organ/i.test(lower)) return 'keys';
  if (/synth|lead|pad/i.test(lower)) return 'synth';
  if (/string|orch/i.test(lower)) return 'strings';
  return 'other';
}
