/**
 * Bulk sample importer — recursive directory scanner with ZIP extraction,
 * incremental import, audio analysis, and filename metadata parsing.
 * Processes files sequentially to control memory usage.
 */

import { readdir, readFile, access } from 'fs/promises';
import { join, extname, resolve } from 'path';
import { execSync } from 'child_process';
import { existsSync, mkdirSync } from 'fs';

import { decodeWav } from '../utils/wav-reader.js';
import { decodeAiff } from '../utils/aiff-reader.js';
import { analyzeAudio } from '../analysis/audio-analyzer.js';
import { parseFilename } from './filename-parser.js';
import { SampleCatalog } from '../catalog.js';

const SUPPORTED_EXTENSIONS = new Set(['.wav', '.aif', '.aiff']);

/**
 * Recursively find all audio files in a directory.
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
async function findAudioFiles(dir) {
  const files = [];

  async function walk(currentDir) {
    let entries;
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return; // Skip directories we can't read
    }

    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        // Skip hidden directories and common non-audio dirs
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
          await walk(fullPath);
        }
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (SUPPORTED_EXTENSIONS.has(ext)) {
          files.push(fullPath);
        }
      }
    }
  }

  await walk(dir);
  return files;
}

/**
 * Find and extract ZIP files in a directory.
 * @param {string} dir
 * @returns {Promise<string[]>} Paths to extracted directories
 */
async function extractZips(dir) {
  const extracted = [];

  async function walk(currentDir) {
    let entries;
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        await walk(fullPath);
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.zip') {
        const extractDir = fullPath.replace(/\.zip$/i, '');
        if (!existsSync(extractDir)) {
          console.log(`  Extracting: ${entry.name}...`);
          try {
            mkdirSync(extractDir, { recursive: true });
            execSync(`unzip -q -o "${fullPath}" -d "${extractDir}"`, {
              timeout: 120000,
              stdio: 'pipe',
            });
            extracted.push(extractDir);
          } catch (err) {
            console.warn(`  Warning: Failed to extract ${entry.name}: ${err.message}`);
          }
        } else {
          extracted.push(extractDir);
        }
      }
    }
  }

  await walk(dir);
  return extracted;
}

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
 * Import samples from a directory into the catalog.
 * @param {string} sourceDir - Directory to import from
 * @param {object} options
 * @param {string} options.catalogDir - Catalog directory (defaults to project samples/)
 * @param {boolean} options.extractZips - Whether to extract ZIP files first (default: true)
 * @param {boolean} options.analyze - Whether to run audio analysis (default: true)
 * @param {string} options.source - Source label (default: 'imported')
 * @returns {Promise<{ imported: number, skipped: number, errors: number, catalog: SampleCatalog }>}
 */
export async function bulkImport(sourceDir, {
  catalogDir,
  extractZips: shouldExtractZips = true,
  analyze = true,
  source = 'imported',
} = {}) {
  const resolvedDir = resolve(sourceDir);

  // Verify source directory exists
  try {
    await access(resolvedDir);
  } catch {
    throw new Error(`Source directory not found: ${resolvedDir}`);
  }

  console.log(`\n=== Bulk Import: ${resolvedDir} ===\n`);

  // Load or create catalog
  const catalog = new SampleCatalog(catalogDir);
  await catalog.load();

  // Extract ZIPs if requested
  if (shouldExtractZips) {
    console.log('Scanning for ZIP files...');
    const extractedDirs = await extractZips(resolvedDir);
    if (extractedDirs.length > 0) {
      console.log(`  Extracted ${extractedDirs.length} ZIP archive(s)\n`);
    }
  }

  // Find all audio files
  console.log('Scanning for audio files...');
  const audioFiles = await findAudioFiles(resolvedDir);
  console.log(`  Found ${audioFiles.length} audio file(s)\n`);

  let imported = 0;
  let skipped = 0;
  let errors = 0;

  // Process files sequentially
  for (let i = 0; i < audioFiles.length; i++) {
    const filePath = audioFiles[i];
    const progress = `[${i + 1}/${audioFiles.length}]`;

    // Skip if already in catalog
    if (catalog.hasFile(filePath)) {
      skipped++;
      continue;
    }

    try {
      // Parse filename metadata
      const filenameMeta = parseFilename(filePath);

      // Decode audio
      const decoded = await decodeFile(filePath);
      if (!decoded) {
        errors++;
        continue;
      }

      // Analyze audio (if enabled)
      let analysisResult = {};
      if (analyze) {
        try {
          analysisResult = analyzeAudio(decoded.samples, decoded.sampleRate, {
            type: filenameMeta.type,
          });
        } catch (err) {
          console.warn(`  ${progress} Analysis failed for ${filenameMeta.name}: ${err.message}`);
        }
      }

      // Merge metadata: filename takes priority over analysis
      const key = filenameMeta.key || analysisResult.key || null;
      const mode = filenameMeta.mode || analysisResult.keyMode || null;
      const bpm = filenameMeta.bpm || analysisResult.bpm || null;
      const type = filenameMeta.type || guessTypeFromFeatures(analysisResult) || 'unknown';
      const classification = filenameMeta.tags.includes('one-shot') ? 'one-shot'
        : filenameMeta.tags.includes('loop') ? 'loop'
        : analysisResult.classification || null;

      // Build tags
      const tags = [...filenameMeta.tags];
      if (classification && !tags.includes(classification)) {
        tags.push(classification);
      }
      if (mode && !tags.includes(mode)) {
        tags.push(mode);
      }

      // Format key with mode suffix for display
      const keyDisplay = key ? (mode === 'minor' ? `${key}m` : key) : null;

      // Build features object for similarity scoring
      const features = {
        rms: analysisResult.rms,
        peak: analysisResult.peak,
        crestFactor: analysisResult.crestFactor,
        zeroCrossingRate: analysisResult.zeroCrossingRate,
        spectralCentroid: analysisResult.spectralCentroid,
        spectralRolloff: analysisResult.spectralRolloff,
        spectralFlatness: analysisResult.spectralFlatness,
        spectralBandwidth: analysisResult.spectralBandwidth,
        attackTime: analysisResult.attackTime,
        decayTime: analysisResult.decayTime,
        sustainLevel: analysisResult.sustainLevel,
        mfccMean: analysisResult.mfccMean,
        mfccVariance: analysisResult.mfccVariance,
      };

      catalog.add({
        name: filenameMeta.name,
        key: key,
        bpm: bpm,
        type: type,
        tags: tags,
        duration: analysisResult.duration || decoded.samples.length / decoded.sampleRate,
        source: source,
        filePath: filePath,
        keyMode: mode,
        keyConfidence: analysisResult.keyConfidence || 0,
        bpmConfidence: analysisResult.bpmConfidence || 0,
        classification: classification,
        spectralCentroid: analysisResult.spectralCentroid || null,
        features: features,
      });

      imported++;
      const metaStr = [
        bpm ? `${bpm}bpm` : null,
        keyDisplay,
        type,
      ].filter(Boolean).join(', ');

      console.log(`  ${progress} ${filenameMeta.name} → ${metaStr}`);

    } catch (err) {
      errors++;
      const name = filePath.split('/').pop();
      console.warn(`  ${progress} Error: ${name}: ${err.message}`);
    }
  }

  // Save catalog
  await catalog.save();

  console.log(`\n=== Import Complete ===`);
  console.log(`  Imported: ${imported}`);
  console.log(`  Skipped (already cataloged): ${skipped}`);
  console.log(`  Errors: ${errors}`);
  console.log(`  Total catalog size: ${catalog.samples.length}`);

  return { imported, skipped, errors, catalog };
}

/**
 * Guess instrument type from audio features when filename doesn't tell us.
 */
function guessTypeFromFeatures(features) {
  if (!features.duration) return null;

  // Very short + high crest = percussive
  if (features.duration < 0.5 && features.crestFactor > 5) {
    if (features.spectralCentroid > 5000) return 'hihat';
    if (features.spectralCentroid < 200) return 'kick';
    return 'percussion';
  }

  // Low spectral centroid = bass
  if (features.spectralCentroid && features.spectralCentroid < 400) return 'bass';

  // Very long duration = pad
  if (features.duration > 4) return 'pad';

  return null;
}
