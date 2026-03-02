#!/usr/bin/env node
/**
 * Analyze all showcase stems for close onset pairs (proxy for delay-like artifacts).
 * A "close pair" = two transient onsets within 80ms of each other.
 */
import { readFile } from 'fs/promises';
import { readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { decodeWav } from '../src/utils/wav-reader.js';

const SAMPLE_RATE = 44100;
const CLOSE_PAIR_MS = 80; // Max gap to count as "echo-like"
const BLOCK_SIZE = 2048; // Larger blocks to avoid detecting individual wave cycles
const ONSET_THRESHOLD = 0.05; // Higher threshold for more meaningful onsets

/**
 * Simple high-pass filter to remove sub-bass (<80Hz) that creates false onsets.
 * Single-pole IIR: y[n] = alpha * (y[n-1] + x[n] - x[n-1])
 */
function highPass(samples, cutoffHz) {
  const rc = 1 / (2 * Math.PI * cutoffHz);
  const dt = 1 / SAMPLE_RATE;
  const alpha = rc / (rc + dt);
  const out = new Float32Array(samples.length);
  out[0] = samples[0];
  for (let i = 1; i < samples.length; i++) {
    out[i] = alpha * (out[i - 1] + samples[i] - samples[i - 1]);
  }
  return out;
}

function detectOnsets(rawSamples) {
  // High-pass filter to ignore bass wave cycles that register as false onsets
  const samples = highPass(rawSamples, 100);

  const numBlocks = Math.floor(samples.length / BLOCK_SIZE);
  const rms = new Float32Array(numBlocks);
  for (let b = 0; b < numBlocks; b++) {
    let sum = 0;
    const off = b * BLOCK_SIZE;
    for (let i = 0; i < BLOCK_SIZE; i++) {
      sum += samples[off + i] * samples[off + i];
    }
    rms[b] = Math.sqrt(sum / BLOCK_SIZE);
  }

  const onsets = [];
  let inOnset = false;
  for (let b = 1; b < numBlocks; b++) {
    const diff = rms[b] - rms[b - 1];
    if (diff > ONSET_THRESHOLD && !inOnset) {
      onsets.push(b * BLOCK_SIZE / SAMPLE_RATE * 1000); // ms
      inOnset = true;
    } else if (diff < 0) {
      inOnset = false;
    }
  }
  return onsets;
}

function countClosePairs(onsets) {
  let count = 0;
  const pairs = [];
  for (let i = 1; i < onsets.length; i++) {
    const gap = onsets[i] - onsets[i - 1];
    if (gap > 5 && gap < CLOSE_PAIR_MS) { // >5ms to skip the same onset
      count++;
      if (pairs.length < 5) pairs.push(`${onsets[i-1].toFixed(1)}-${onsets[i].toFixed(1)}ms (gap=${gap.toFixed(1)})`);
    }
  }
  return { count, pairs };
}

async function main() {
  const showcaseDir = join(import.meta.dirname, '..', 'showcase');
  const genres = readdirSync(showcaseDir)
    .filter(d => d.endsWith('_stems'))
    .sort();

  let totalPairs = 0;

  for (const stemDir of genres) {
    const genre = stemDir.replace(/_stems$/, '');
    const stemPath = join(showcaseDir, stemDir);
    const stems = readdirSync(stemPath).filter(f => f.endsWith('.wav')).sort();

    let genrePairs = 0;
    console.log(`\n--- ${genre} ---`);

    for (const stem of stems) {
      const buf = await readFile(join(stemPath, stem));
      const decoded = decodeWav(buf);
      const onsets = detectOnsets(decoded.samples);
      const { count, pairs } = countClosePairs(onsets);

      genrePairs += count;
      const stemName = stem.replace('.wav', '');
      if (count > 0) {
        console.log(`  ${stemName}: ${count} close pairs (${onsets.length} onsets)`);
        for (const p of pairs) console.log(`    ${p}`);
      } else {
        console.log(`  ${stemName}: CLEAN (${onsets.length} onsets)`);
      }
    }

    totalPairs += genrePairs;
    console.log(`  TOTAL: ${genrePairs} close pairs`);
  }

  console.log(`\n=== GRAND TOTAL: ${totalPairs} close pairs across all genres ===`);
}

main().catch(err => { console.error(err); process.exit(1); });
