#!/usr/bin/env node
/**
 * Debug: Generate lofi track with effects disabled vs enabled,
 * and do autocorrelation to detect delay-like repetition in the output.
 */
import { readFile } from 'fs/promises';
import { Composer } from '../src/composer.js';
import { Mixer } from '../src/mixer.js';
import { Catalog } from '../src/catalog.js';
import { decodeWav } from '../src/utils/wav-reader.js';
import { SAMPLE_RATE } from '../src/generator.js';

// Load catalog
const catalogData = JSON.parse(await readFile('samples/catalog.json', 'utf8'));
const catalog = new Catalog();
catalog.samples = catalogData;

// Compose
const composer = new Composer({
  key: 'D', bpm: 85, genre: 'lofi', structure: 'simple',
  catalog, useCatalogSamples: true,
});
await composer.resolveSamples();
const arrangement = composer.compose();

// Render with NO per-track effects, NO reverb/delay sends
const mixerClean = new Mixer({
  genre: 'lofi',
  trackEffects: {
    // Disable everything for every track
    kick: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    snare: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    hihat: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    clap: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    bass: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    chords: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    melody: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    arp: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
    pad: { eq: { enabled: false }, compressor: { enabled: false }, saturation: { enabled: false }, bitcrusher: { enabled: false }, reverb: { enabled: false }, delay: { enabled: false } },
  },
});
const cleanAudio = mixerClean.render(arrangement);
await mixerClean.exportWav(cleanAudio, 'showcase/debug_lofi_NO_EFFECTS.wav');

// Render with normal effects
const mixerNormal = new Mixer({ genre: 'lofi' });
const normalAudio = mixerNormal.render(arrangement);
await mixerNormal.exportWav(normalAudio, 'showcase/debug_lofi_NORMAL.wav');

// Autocorrelation analysis on both outputs
function findDelayPeaks(audio, label) {
  // Check autocorrelation at common delay offsets (50-500ms)
  const minLag = Math.floor(SAMPLE_RATE * 0.02); // 20ms
  const maxLag = Math.floor(SAMPLE_RATE * 0.5);   // 500ms
  const windowSize = Math.floor(SAMPLE_RATE * 2);  // Analyze first 2 seconds
  const start = Math.floor(SAMPLE_RATE * 5); // Skip intro, start at 5s

  // Normalize
  let rms = 0;
  for (let i = start; i < start + windowSize && i < audio.length; i++) {
    rms += audio[i] * audio[i];
  }
  rms = Math.sqrt(rms / windowSize);

  const peaks = [];
  for (let lag = minLag; lag < maxLag; lag += 10) {
    let sum = 0;
    let count = 0;
    for (let i = start; i < start + windowSize && i + lag < audio.length; i++) {
      sum += audio[i] * audio[i + lag];
      count++;
    }
    const corr = sum / (count * rms * rms);
    if (corr > 0.3) { // Significant correlation
      peaks.push({ lagMs: (lag / SAMPLE_RATE * 1000).toFixed(1), correlation: corr.toFixed(3) });
    }
  }

  console.log(`\n${label} — Autocorrelation peaks (>0.3):`);
  if (peaks.length === 0) {
    console.log('  No significant delay-like correlations found');
  } else {
    // Group nearby peaks
    const grouped = [];
    for (const p of peaks) {
      if (grouped.length === 0 || parseFloat(p.lagMs) - parseFloat(grouped[grouped.length-1].lagMs) > 20) {
        grouped.push(p);
      } else if (parseFloat(p.correlation) > parseFloat(grouped[grouped.length-1].correlation)) {
        grouped[grouped.length-1] = p;
      }
    }
    for (const p of grouped.slice(0, 10)) {
      console.log(`  Lag: ${p.lagMs}ms, Correlation: ${p.correlation}`);
    }
  }
}

findDelayPeaks(cleanAudio.left, 'NO EFFECTS (clean)');
findDelayPeaks(normalAudio.left, 'NORMAL (with effects)');

// Also check the showcase file
const showcaseBuf = await readFile('showcase/lofi_D_85bpm.wav');
const showcaseDecoded = decodeWav(showcaseBuf);
findDelayPeaks(showcaseDecoded.samples, 'SHOWCASE FILE (what user hears)');

console.log('\nDone. Listen to showcase/debug_lofi_NO_EFFECTS.wav vs showcase/debug_lofi_NORMAL.wav');
