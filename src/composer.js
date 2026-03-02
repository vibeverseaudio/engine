/**
 * AI Composer / Arranger
 *
 * Takes a catalog of samples and music theory rules to generate
 * song arrangements. Handles:
 * - Song structure (intro, verse, chorus, bridge, outro)
 * - Drum pattern generation
 * - Chord progression selection
 * - Bass line generation
 * - Melody/arp generation
 * - Sample selection and pitch correction
 */

import {
  getProgression,
  getScale,
  getChord,
  durationToSamples,
  pick,
  NOTE_NAMES,
} from './utils/music-theory.js';

import {
  generateKick,
  generateSnare,
  generateHiHat,
  generateClap,
  generateBass,
  generateSynth,
  generatePad,
  generateArp,
  generateImpactHit,
  SAMPLE_RATE,
} from './generator.js';

import { statSync } from 'fs';
import { WavWriter } from './utils/wav-writer.js';
import { MarkovMelody } from './composition/markov-melody.js';
import { humanizePattern, humanizeVelocity, applySwing, applyVelocityCurve, dynamicSwell } from './composition/humanize.js';
import { loadSampleAudio, transposeSample, fitToLength, normalizeSample, clearCache } from './sample-loader.js';
import { similarity } from './analysis/sample-similarity.js';
import {
  generateEnergyCurve,
  resolveTrackActivation,
  variateDrumPattern,
  generateTransition,
  generateNoiseRiser,
  getSectionVariation,
  getBassPattern,
} from './composition/arranger.js';
import { generateMotifMelody, generateSeedMotif, generateCounterMelody } from './composition/motif-melody.js';
import { selectProgressionsForSong, injectChromaticChord, getHarmonicRhythm, getChordAtBeat } from './composition/emotional-chords.js';

// Max file size for one-shot samples (~2s of mono 16-bit 44100Hz audio).
// Filters out full tracks mislabeled as one-shots in the catalog.
const MAX_ONESHOT_FILE_BYTES = 200_000;

// ─── Song Structure Templates ─────────────────────────────────

const STRUCTURES = {
  simple:    ['intro', 'verse', 'chorus', 'verse', 'chorus', 'outro'],
  standard:  ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus', 'outro'],
  edm:       ['intro', 'buildup', 'drop', 'breakdown', 'buildup', 'drop', 'outro'],
  lofi:      ['intro', 'verse', 'verse', 'chorus', 'verse', 'outro'],
  minimal:   ['intro', 'verse', 'chorus', 'outro'],
};

// ─── Drum Pattern Templates ───────────────────────────────────
// Each pattern is 16 steps (1 bar of 16th notes)
// 1 = hit, 0 = rest, 0.5 = ghost note (lower velocity)

const DRUM_PATTERNS = {
  basic: {
    kick:  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  },
  hiphop: {
    kick:  [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.5],
    hihat: [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1],
  },
  house: {
    kick:  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    clap:  [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hihat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
  },
  trap: {
    kick:  [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hihat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  lofi: {
    kick:  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0.5, 0, 0, 0, 0.5, 1, 0, 0, 0],
    hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  },
  jazz: {
    // Swing-ish ride feel with backbeat accents.
    kick:  [1, 0, 0, 0, 0.3, 0, 0, 0, 0.7, 0, 0, 0, 0.4, 0, 0, 0],
    snare: [0, 0, 0, 0, 0.7, 0, 0.25, 0, 0, 0, 0, 0, 0.9, 0, 0.3, 0],
    hihat: [0.8, 0, 0.45, 0, 0.75, 0, 0.5, 0, 0.8, 0, 0.45, 0, 0.75, 0, 0.5, 0],
  },
  dnb: {
    kick:  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
  },
};

/**
 * Find where the first hit ends in a sample by detecting the second onset.
 * Uses energy envelope analysis: after the initial peak decays, a sharp
 * energy rise signals a second hit. Returns the cutoff point (in samples).
 */
export function findFirstHitEnd(audio, maxSamples) {
  const blockSize = 64;
  const limit = Math.min(audio.length, maxSamples);
  if (limit < blockSize * 4) return limit;

  // Compute energy envelope
  const numBlocks = Math.floor(limit / blockSize);
  const envelope = new Float32Array(numBlocks);
  for (let b = 0; b < numBlocks; b++) {
    let sum = 0;
    const off = b * blockSize;
    for (let j = 0; j < blockSize; j++) sum += audio[off + j] * audio[off + j];
    envelope[b] = Math.sqrt(sum / blockSize);
  }

  // Find peak energy (should be near the start — the attack)
  let peakIdx = 0, peakVal = 0;
  const peakScanBlocks = Math.min(numBlocks, Math.ceil(SAMPLE_RATE * 0.02 / blockSize));
  for (let b = 0; b < peakScanBlocks; b++) {
    if (envelope[b] > peakVal) { peakVal = envelope[b]; peakIdx = b; }
  }
  if (peakVal < 0.01) return limit;

  // After the peak, find the local minimum (where the hit has decayed)
  let minVal = peakVal, minIdx = peakIdx;
  const searchStart = peakIdx + 1;
  for (let b = searchStart; b < numBlocks; b++) {
    if (envelope[b] < minVal) { minVal = envelope[b]; minIdx = b; }
    // If energy starts rising significantly above the minimum, we found a second onset
    if (b > minIdx && envelope[b] > minVal * 3 && envelope[b] > peakVal * 0.15) {
      // Cut 5ms before the rise
      const cutSample = Math.max(0, (minIdx * blockSize) - Math.floor(SAMPLE_RATE * 0.005));
      // Don't cut shorter than 50ms (too short for a usable hit)
      if (cutSample > Math.floor(SAMPLE_RATE * 0.05)) return cutSample;
    }
  }

  return limit;
}

// ─── Genre-Specific Arp Configuration ─────────────────────────

const ARP_CONFIGS = {
  pop: {
    patterns: ['up', 'updown'],
    noteValues: ['1/8', '1/16'],
    waveforms: ['triangle', 'sine'],
    octaveOffset: [1, 2],
    gainRange: [0.15, 0.25],
    filterRange: [2000, 5000],
  },
  edm: {
    patterns: ['up', 'updown', 'down'],
    noteValues: ['1/16', '1/32'],
    waveforms: ['sawtooth', 'square'],
    octaveOffset: [2, 3],
    gainRange: [0.2, 0.35],
    filterRange: [3000, 8000],
  },
  lofi: {
    patterns: ['up', 'random'],
    noteValues: ['1/8', '1/4'],
    waveforms: ['triangle', 'sine'],
    octaveOffset: [1, 2],
    gainRange: [0.1, 0.18],
    filterRange: [1200, 2500],
  },
  hiphop: {
    patterns: ['up', 'random', 'down'],
    noteValues: ['1/8', '1/16'],
    waveforms: ['sine', 'triangle'],
    octaveOffset: [0, 1],
    gainRange: [0.12, 0.22],
    filterRange: [1500, 3500],
  },
  trap: {
    patterns: ['up', 'updown', 'random'],
    noteValues: ['1/16', '1/32'],
    waveforms: ['sine', 'triangle'],
    octaveOffset: [0, 1],
    gainRange: [0.12, 0.22],
    filterRange: [1200, 3000],
  },
  rock: {
    patterns: ['up', 'updown'],
    noteValues: ['1/8', '1/16'],
    waveforms: ['sawtooth', 'square'],
    octaveOffset: [1, 2],
    gainRange: [0.18, 0.3],
    filterRange: [2000, 5000],
  },
  house: {
    patterns: ['up', 'updown', 'down'],
    noteValues: ['1/16'],
    waveforms: ['sawtooth', 'triangle'],
    octaveOffset: [2],
    gainRange: [0.2, 0.3],
    filterRange: [3000, 7000],
  },
  dnb: {
    patterns: ['up', 'random', 'updown'],
    noteValues: ['1/16', '1/32'],
    waveforms: ['sawtooth', 'square'],
    octaveOffset: [2, 3],
    gainRange: [0.2, 0.3],
    filterRange: [3000, 8000],
  },
  jazz: {
    patterns: ['up', 'random'],
    noteValues: ['1/8', '1/4'],
    waveforms: ['sine', 'triangle'],
    octaveOffset: [1],
    gainRange: [0.1, 0.18],
    filterRange: [1500, 3000],
  },
};

// ─── Genre-Specific Synth Presets ─────────────────────────────
// Controls melody and arp synth character per genre.

export const SYNTH_PRESETS = {
  lofi: {
    melody: { waveform: 'sine', osc2Mix: 0.15, osc2Detune: 3, vibrato: 2.5, vibratoDepth: 8, saturationDrive: 1.3, saturationMix: 0.25, attack: 0.03, decay: 0.15, sustain: 0.55, release: 0.2, baseGain: 0.38 },
    arp:   { voices: 2, detuneSpread: 8, filterQ: 1.5, filterEnvAmount: 0.3, saturationDrive: 1.0 },
    pad:   { voices: 2, detuneSpread: 8, attack: 0.4, decay: 0.3, sustain: 0.6, release: 0.4, filterCutoff: 2000, gain: 0.30 },
  },
  edm: {
    melody: { waveform: 'sawtooth', osc2Mix: 0.4, osc2Detune: 8, vibrato: 0, vibratoDepth: 0, saturationDrive: 2.0, saturationMix: 0.35, attack: 0.005, decay: 0.08, sustain: 0.6, release: 0.08, baseGain: 0.45 },
    arp:   { voices: 5, detuneSpread: 18, filterQ: 4.0, filterEnvAmount: 0.6, saturationDrive: 1.5 },
    pad:   { voices: 5, detuneSpread: 20, attack: 0.1, decay: 0.2, sustain: 0.7, release: 0.3, filterCutoff: 4000, gain: 0.35 },
  },
  hiphop: {
    melody: { waveform: 'triangle', osc2Mix: 0.2, osc2Detune: 4, vibrato: 3, vibratoDepth: 6, saturationDrive: 1.0, saturationMix: 0.15, attack: 0.015, decay: 0.12, sustain: 0.5, release: 0.15, baseGain: 0.40 },
    arp:   { voices: 2, detuneSpread: 10, filterQ: 2.0, filterEnvAmount: 0.3, saturationDrive: 0 },
    pad:   { voices: 2, detuneSpread: 6, attack: 0.3, decay: 0.25, sustain: 0.55, release: 0.35, filterCutoff: 2500, gain: 0.28 },
  },
  pop: {
    melody: { waveform: 'triangle', osc2Mix: 0.25, osc2Detune: 5, vibrato: 4, vibratoDepth: 10, saturationDrive: 0, saturationMix: 0, attack: 0.01, decay: 0.1, sustain: 0.6, release: 0.12, baseGain: 0.42 },
    arp:   { voices: 3, detuneSpread: 12, filterQ: 2.5, filterEnvAmount: 0.4, saturationDrive: 0 },
    pad:   { voices: 3, detuneSpread: 12, attack: 0.2, decay: 0.2, sustain: 0.65, release: 0.3, filterCutoff: 3500, gain: 0.32 },
  },
  trap: {
    melody: { waveform: 'sine', osc2Mix: 0.2, osc2Detune: 3, vibrato: 3, vibratoDepth: 6, saturationDrive: 0.8, saturationMix: 0.1, attack: 0.015, decay: 0.12, sustain: 0.45, release: 0.12, baseGain: 0.40 },
    arp:   { voices: 2, detuneSpread: 8, filterQ: 1.5, filterEnvAmount: 0.2, saturationDrive: 0.5 },
    pad:   { voices: 3, detuneSpread: 10, attack: 0.15, decay: 0.2, sustain: 0.6, release: 0.3, filterCutoff: 2000, gain: 0.30 },
  },
  rock: {
    melody: { waveform: 'sawtooth', osc2Mix: 0.35, osc2Detune: 7, vibrato: 5, vibratoDepth: 12, saturationDrive: 2.5, saturationMix: 0.35, attack: 0.008, decay: 0.1, sustain: 0.55, release: 0.1, baseGain: 0.44 },
    arp:   { voices: 3, detuneSpread: 14, filterQ: 2.0, filterEnvAmount: 0.4, saturationDrive: 1.5 },
    pad:   { voices: 4, detuneSpread: 18, attack: 0.15, decay: 0.2, sustain: 0.6, release: 0.3, filterCutoff: 3500, gain: 0.35 },
  },
  house: {
    melody: { waveform: 'sawtooth', osc2Mix: 0.3, osc2Detune: 6, vibrato: 0, vibratoDepth: 0, saturationDrive: 1.5, saturationMix: 0.25, attack: 0.008, decay: 0.1, sustain: 0.55, release: 0.1, baseGain: 0.42 },
    arp:   { voices: 4, detuneSpread: 16, filterQ: 3.5, filterEnvAmount: 0.5, saturationDrive: 1.0 },
    pad:   { voices: 4, detuneSpread: 16, attack: 0.15, decay: 0.2, sustain: 0.65, release: 0.3, filterCutoff: 3800, gain: 0.33 },
  },
  dnb: {
    melody: { waveform: 'sawtooth', osc2Mix: 0.35, osc2Detune: 8, vibrato: 0, vibratoDepth: 0, saturationDrive: 2.0, saturationMix: 0.3, attack: 0.005, decay: 0.08, sustain: 0.55, release: 0.08, baseGain: 0.44 },
    arp:   { voices: 5, detuneSpread: 20, filterQ: 4.0, filterEnvAmount: 0.6, saturationDrive: 1.5 },
    pad:   { voices: 4, detuneSpread: 18, attack: 0.1, decay: 0.2, sustain: 0.65, release: 0.3, filterCutoff: 4000, gain: 0.35 },
  },
  jazz: {
    melody: { waveform: 'sine', osc2Mix: 0.1, osc2Detune: 2, vibrato: 4, vibratoDepth: 8, saturationDrive: 0, saturationMix: 0, attack: 0.02, decay: 0.15, sustain: 0.6, release: 0.2, baseGain: 0.38 },
    arp:   { voices: 1, detuneSpread: 0, filterQ: 1.0, filterEnvAmount: 0, saturationDrive: 0 },
    pad:   { voices: 2, detuneSpread: 5, attack: 0.35, decay: 0.3, sustain: 0.6, release: 0.4, filterCutoff: 2200, gain: 0.28 },
  },
};

/**
 * Main composition engine.
 */
export class Composer {
  constructor(opts = {}) {
    this.key = opts.key || pick(NOTE_NAMES);
    this.bpm = opts.bpm || pick([80, 90, 100, 110, 120, 128, 140]);
    this.genre = opts.genre || 'pop';
    this.structure = opts.structure || 'simple';
    this.catalog = opts.catalog || null;
    this.humanize = opts.humanize !== false; // On by default
    this.useMarkov = opts.useMarkov !== false; // On by default
    this.sampleSelections = opts.sampleSelections || {};
    this.useCatalogSamples = opts.useCatalogSamples !== false;
    this.kit = opts.kit || null;          // Kit object with slots
    this.drift = opts.drift ?? 1.0;       // 0 = kit only, 1 = full random
    this._resolvedSamples = {};

    // Derived
    this.beatDuration = 60 / this.bpm;
    this.barDuration = this.beatDuration * 4; // 4/4 time
    this.stepDuration = this.barDuration / 16; // 16th note

    // Initialize Markov melody generator
    if (this.useMarkov) {
      const scaleForGenre = this.genre === 'lofi' ? 'pentatonicMinor' :
                            this.genre === 'edm' ? 'minor' :
                            this.genre === 'hiphop' ? 'pentatonicMinor' :
                            this.genre === 'blues' ? 'blues' : 'major';
      this.markov = new MarkovMelody({
        key: this.key,
        scale: scaleForGenre,
        style: this.genre === 'trap' ? 'hiphop' : (this.genre || 'pop'),
        octave: 5,
      });
    }
  }

  /**
   * Pre-load catalog samples for each track type.
   * Call before compose(). Resolves user selections or auto-selects from catalog.
   */
  async resolveSamples() {
    if (!this.catalog || !this.useCatalogSamples) return;

    // Consider imported and generated samples (exclude synth-generated library)
    const imported = this.catalog.samples.filter(s => s.source === 'imported' || s.source === 'generated');
    if (imported.length === 0) return;

    // Map track types to compatible sample types
    const TYPE_ALIASES = {
      kick:  ['kick'],
      snare: ['snare'],
      hihat: ['hihat', 'percussion'],
      clap:  ['clap', 'percussion'],
      bass:  ['bass'],
      synth: ['synth', 'keys', 'lead', 'pluck'],
      pad:   ['pad', 'strings', 'atmosphere', 'ambient', 'chord'],
    };

    // Note: 'pad' excluded — catalog pad samples are rhythmic (guitars, xylophones)
    // and create delay-like artifacts when used as sustained chords. Synth fallback
    // (generatePad) produces clean results. Users can still explicitly select via UI.
    const trackTypes = ['kick', 'snare', 'hihat', 'clap', 'bass', 'synth'];
    const usedIds = new Set();

    // Resolve sequentially so each track excludes already-picked samples
    for (const trackType of trackTypes) {
      const selectedId = this.sampleSelections[trackType];
      const kitSampleId = this.kit?.slots?.[trackType];

      let sample;
      if (selectedId) {
        // Explicit user selection always wins
        sample = this.catalog.samples.find(s => s.id === selectedId);
      } else if (kitSampleId && this.drift < 1.0) {
        // Kit + drift: decide whether to use kit sample or explore
        const kitSample = this.catalog.samples.find(s => s.id === kitSampleId);
        if (kitSample && Math.random() > this.drift) {
          // Use kit sample directly
          sample = kitSample;
        } else if (kitSample) {
          // Drift: pick from neighbors by similarity to kit sample
          const aliases = TYPE_ALIASES[trackType] || [trackType];
          const candidates = imported.filter(s => aliases.includes(s.type) && s.id !== kitSampleId && !usedIds.has(s.id));
          if (candidates.length > 0) {
            // Score by similarity to kit sample (lower = more similar)
            const scored = candidates.map(s => ({
              sample: s,
              score: similarity(kitSample, s),
            }));
            scored.sort((a, b) => a.score - b.score);
            // Pick from the top candidates proportional to drift
            const poolSize = Math.max(1, Math.ceil(scored.length * this.drift));
            const pool = scored.slice(0, poolSize);
            sample = pick(pool).sample;
          } else {
            sample = kitSample;
          }
        }
      } else {
        // Auto-select: find candidates matching type aliases, prefer key/bpm compatibility
        const aliases = TYPE_ALIASES[trackType] || [trackType];
        let candidates = imported.filter(s => aliases.includes(s.type) && !usedIds.has(s.id));
        if (candidates.length === 0) continue;

        // Filter out loops for roles that need one-shots.
        // Drum loops sound broken as triggered hits, bass loops have rhythmic
        // transients that create echo-like artifacts, and pad loops with many
        // onsets cause delay effects in chords. Synth fallback is cleaner.
        const isDrum = ['kick', 'snare', 'hihat', 'clap'].includes(trackType);
        const needsOneShot = isDrum || trackType === 'bass';
        if (needsOneShot) {
          const oneShots = candidates.filter(s =>
            !(s.tags && s.tags.includes('loop'))
          );
          if (oneShots.length > 0) candidates = oneShots;
          else continue; // No one-shots available → skip, will use synth fallback

          // Also filter by file size to exclude full tracks mislabeled as one-shots.
          // Many imported "one-shot" samples are actually multi-second tracks with
          // dozens of internal onsets that create delay-like artifacts.
          const shortSamples = candidates.filter(s => {
            try { return statSync(s.filePath).size <= MAX_ONESHOT_FILE_BYTES; } catch { return false; }
          });
          if (shortSamples.length > 0) candidates = shortSamples;
          // If all candidates are long, keep them — findFirstHitEnd will isolate first hit
        }
        // For pad (used as chords), prefer non-loop or sustained samples
        if (trackType === 'pad') {
          const nonLoops = candidates.filter(s =>
            !(s.tags && s.tags.includes('loop'))
          );
          if (nonLoops.length > 0) candidates = nonLoops;
          // If only loops available, keep them — chords fadein will smooth transients
        }

        // Score candidates with random base for variety
        const scored = candidates.map(s => {
          let score = Math.random() * 0.5; // Small random base for variety without dominating
          if (s.type === trackType) score += 4; // Exact type match beats alias
          if (s.key && s.key === this.key) score += 10;
          if (s.bpm && Math.abs(s.bpm - this.bpm) <= 10) score += 5;
          if (s.bpm && Math.abs(s.bpm - this.bpm) <= 3) score += 3;
          // Prefer one-shots for drums, loops for melodic
          if (isDrum) {
            if (s.tags && s.tags.includes('one-shot')) score += 3;
          } else {
            if (s.tags && s.tags.includes('loop')) score += 2;
          }
          return { sample: s, score };
        });
        scored.sort((a, b) => b.score - a.score);
        const topN = scored.slice(0, Math.min(10, scored.length));
        sample = pick(topN).sample;
      }

      if (sample) {
        try {
          const audio = await loadSampleAudio(sample);
          this._resolvedSamples[trackType] = { sample, audio };
          usedIds.add(sample.id);
        } catch (err) {
          console.warn(`   Warning: Failed to load ${trackType} sample: ${err.message}`);
        }
      }
    }

    // Log what was resolved
    for (const [track, { sample }] of Object.entries(this._resolvedSamples)) {
      console.log(`   ${track}: ${sample.name} (${sample.source})`);
    }
  }

  /**
   * Generate a complete song arrangement.
   * Returns an object with all the data needed for the mixer.
   */
  compose() {
    console.log(`\n🎵 Composing in ${this.key} at ${this.bpm} BPM (${this.genre} style)`);

    // Get song structure
    const sections = STRUCTURES[this.structure] || STRUCTURES.simple;
    this._lastStructure = sections;
    console.log(`   Structure: ${sections.join(' → ')}`);

    // --- Passion Engine: per-section chord progressions ---
    const sectionProgressions = selectProgressionsForSong(this.key, this.genre, sections);
    this._lastProgressions = sectionProgressions;

    // Log the contrasting progressions
    for (const [sect, prog] of Object.entries(sectionProgressions)) {
      console.log(`   ${sect}: ${prog.chords.map(c => `${c.root}${c.type}`).join(' → ')} (${prog.emotion})`);
    }

    // Inject a borrowed chord in the final chorus for emotional impact (50% chance)
    if (sectionProgressions.chorus && Math.random() > 0.5) {
      const chords = sectionProgressions.chorus.chords;
      if (chords.length >= 3) {
        sectionProgressions.chorus.chords = injectChromaticChord(chords, this.key, chords.length - 2, 'borrowed');
      }
    }

    // Fallback: global progression for sections not in the DB
    const progressionStyle = this.getProgressionStyle();
    const fallbackProgression = getProgression(this.key, progressionStyle);

    // Select drum pattern
    const drumPattern = this.getDrumPattern();

    // --- Passion Engine: energy curve + track activation ---
    const energyCurve = generateEnergyCurve(
      sections,
      (name) => this.getSectionBars(name),
      this.genre
    );
    const trackActivation = resolveTrackActivation(energyCurve, this.genre);

    // --- Passion Engine: generate seed motif ONCE for the entire song ---
    // This gives the song melodic identity — every section develops this same motif
    const scaleForMotif = this.genre === 'lofi' ? 'pentatonicMinor' :
                          this.genre === 'edm' ? 'minor' :
                          this.genre === 'hiphop' ? 'pentatonicMinor' :
                          this.genre === 'blues' ? 'blues' : 'major';
    const motifScale = getScale(this.key, scaleForMotif);
    const motifScaleNotes = [];
    for (let oct = 3; oct <= 6; oct++) {
      for (const note of motifScale) motifScaleNotes.push(`${note}${oct}`);
    }
    const firstChord = sectionProgressions.verse?.chords[0]?.notes
      || sectionProgressions.chorus?.chords[0]?.notes
      || getChord(this.key, 'major', 4);
    this._songSeedMotif = generateSeedMotif(firstChord, motifScaleNotes, this.genre);
    console.log(`   Seed motif: ${this._songSeedMotif.intervals.join(',')} (${this._songSeedMotif.length} notes)`);

    // Count section occurrences for variation tracking
    const sectionCounts = {};
    const sectionTotalOccurrences = {};
    for (const name of sections) {
      sectionTotalOccurrences[name] = (sectionTotalOccurrences[name] || 0) + 1;
    }

    // Generate the arrangement
    const arrangement = {
      key: this.key,
      bpm: this.bpm,
      genre: this.genre,
      sampleRate: SAMPLE_RATE,
      barDuration: this.barDuration,
      sections: [],
    };

    let globalBar = 0;
    for (let si = 0; si < sections.length; si++) {
      const sectionName = sections[si];
      const bars = this.getSectionBars(sectionName);

      // Track occurrence count
      sectionCounts[sectionName] = (sectionCounts[sectionName] || 0) + 1;
      const occurrence = sectionCounts[sectionName];
      const totalOccurrences = sectionTotalOccurrences[sectionName];

      // Slice energy curve and activation for this section
      const sectionEnergy = energyCurve.slice(globalBar, globalBar + bars);
      const sectionActivation = trackActivation.slice(globalBar, globalBar + bars);

      // Get variation parameters
      const variation = getSectionVariation(sectionName, occurrence, totalOccurrences);

      // Get per-section progression (or fallback)
      const sectionProg = sectionProgressions[sectionName] || null;
      const progression = sectionProg ? sectionProg.chords : fallbackProgression;
      const harmonicRhythmType = sectionProg ? sectionProg.harmonicRhythmType : 'whole';

      // Generate transition to next section
      const nextSection = si < sections.length - 1 ? sections[si + 1] : null;
      const transition = nextSection
        ? generateTransition(sectionName, nextSection, this.barDuration, sectionEnergy[sectionEnergy.length - 1]?.energy || 0.5, this.genre)
        : null;

      const section = this.composeSection(sectionName, progression, drumPattern, {
        sectionEnergy,
        sectionActivation,
        variation,
        transition,
        occurrence,
        harmonicRhythmType,
      });
      arrangement.sections.push(section);
      globalBar += bars;
    }

    // Calculate total duration
    arrangement.totalDuration = arrangement.sections.reduce(
      (sum, s) => sum + s.bars * this.barDuration, 0
    );
    arrangement.totalSamples = durationToSamples(arrangement.totalDuration);

    console.log(`   Total duration: ${arrangement.totalDuration.toFixed(1)}s`);
    console.log(`   Total sections: ${arrangement.sections.length}`);

    clearCache();
    return arrangement;
  }

  /**
   * Compose a single section of the song.
   * @param {string} sectionName
   * @param {Array} progression - Chord progression
   * @param {string} drumPatternName - Drum pattern key
   * @param {Object} opts - Passion engine data
   */
  composeSection(sectionName, progression, drumPatternName, opts = {}) {
    const {
      sectionEnergy = null,
      sectionActivation = null,
      variation = {},
      transition = null,
      harmonicRhythmType = 'whole',
    } = opts;

    const barsPerSection = this.getSectionBars(sectionName);
    // Use average energy from curve, falling back to static intensity
    const intensity = sectionEnergy
      ? sectionEnergy.reduce((sum, e) => sum + e.energy, 0) / sectionEnergy.length
      : this.getSectionIntensity(sectionName);
    const pattern = DRUM_PATTERNS[drumPatternName] || DRUM_PATTERNS.basic;

    // Generate drum tracks — energy-driven per-bar variation
    const drumTracks = this.generateDrumSection(
      pattern, barsPerSection, intensity, sectionName,
      { sectionEnergy, sectionActivation, variation }
    );

    // Generate harmonic content — track activation based on majority of bars
    const activeBars = (trackName) => sectionActivation
      ? sectionActivation.filter(a => a[trackName]?.active).length
      : 0;
    const activationThreshold = sectionActivation ? sectionActivation.length * 0.4 : 0;

    const chordsActive = sectionActivation
      ? (activeBars('chords') + activeBars('pad')) / 2 >= activationThreshold
      : true;
    const chordTrack = chordsActive
      ? this.generateChordSection(progression, barsPerSection, intensity, sectionName, { sectionEnergy, harmonicRhythmType })
      : null;

    const bassActive = sectionActivation
      ? activeBars('bass') >= activationThreshold
      : sectionName !== 'intro' || intensity >= 0.5;
    const bassResult = bassActive
      ? this.generateBassSection(progression, barsPerSection, intensity, sectionName, { sectionEnergy, variation, harmonicRhythmType })
      : null;
    // generateBassSection now returns { buffer, noteLog } or null
    const bassTrack = bassResult?.buffer ?? bassResult;
    const bassNoteLog = bassResult?.noteLog ?? [];

    // Melody: energy-driven threshold based on majority of bars
    const melodyActive = sectionActivation
      ? activeBars('melody') >= activationThreshold
      : ['chorus', 'drop', 'bridge'].includes(sectionName);
    let melodyTrack = null;
    let melodyEvents = null;
    if (melodyActive) {
      const melodyResult = this.generateMelodySection(
        progression, barsPerSection, intensity,
        { sectionName, sectionEnergy, variation, occurrence: opts.occurrence, harmonicRhythmType }
      );
      melodyTrack = melodyResult.buffer;
      melodyEvents = melodyResult.events;
    }

    // Counter-melody: generate when arranger flags it (verse 3+, etc.)
    let counterMelodyTrack = null;
    if (variation.addCounterMelody && melodyActive && this._songSeedMotif) {
      const counterEvents = generateCounterMelody({
        key: this.key,
        scaleName: this.genre === 'lofi' ? 'pentatonicMinor' :
                   this.genre === 'edm' ? 'minor' :
                   this.genre === 'hiphop' ? 'pentatonicMinor' : 'major',
        progression,
        bars: barsPerSection,
        genre: this.genre,
        sectionName,
        seedMotif: this._songSeedMotif,
        primaryEvents: melodyEvents || [],
        harmonicRhythmType,
      });

      if (counterEvents.length > 0) {
        counterMelodyTrack = this.renderMelodyEvents(
          counterEvents, barsPerSection, 0.45, sectionName, sectionEnergy, intensity
        );
      }
    }

    // Arp: energy-driven threshold based on majority of bars
    const arpActive = sectionActivation
      ? activeBars('arp') >= activationThreshold
      : ['buildup', 'verse'].includes(sectionName) && Math.random() > 0.3;
    let arpTrack = null;
    if (arpActive) {
      arpTrack = this.generateArpSection(progression, barsPerSection, intensity, { sectionEnergy });
    }

    // Pad: textural layer active in choruses, drops, bridges at moderate+ intensity
    let padTrack = null;
    const padActive = sectionActivation
      ? activeBars('pad') >= activationThreshold
      : ['chorus', 'drop', 'bridge'].includes(sectionName) && intensity >= 0.5;
    if (padActive && chordsActive) {
      padTrack = this.generatePadSection(progression, barsPerSection, intensity, sectionName, { sectionEnergy, harmonicRhythmType });
    }

    // Add noise riser for buildup sections
    if (sectionName === 'buildup') {
      const riser = generateNoiseRiser(barsPerSection * this.barDuration, 0.25);
      if (!drumTracks._transition) {
        drumTracks._transition = riser;
      }
    }

    // Embed transition audio into section
    if (transition && transition.audio) {
      drumTracks._transition = transition.audio;
      drumTracks._transitionOffsetBeats = transition.offsetBeats;
    }

    // Overlay impact hit at the beginning of chorus/drop sections
    if (sectionName === 'chorus' || sectionName === 'drop') {
      const impactHit = generateImpactHit(this.genre);
      if (impactHit) {
        if (!drumTracks.kick) drumTracks.kick = new Float32Array(durationToSamples(barsPerSection * this.barDuration));
        WavWriter.overlay(drumTracks.kick, impactHit, 0, 0.4);
      }
    }

    // Handle silence-gap transitions (buildup → drop)
    // Mute the last beat of all tracks to create dramatic silence before the drop
    if (transition && transition.type === 'silence-gap') {
      const silenceSamples = durationToSamples(transition.silenceDuration);
      const sectionSamples = durationToSamples(barsPerSection * this.barDuration);
      const muteStart = sectionSamples - silenceSamples;
      const fadeSamples = Math.floor(SAMPLE_RATE * 0.01); // 10ms fade-out to avoid click

      // Mute all drum tracks
      for (const [element, buf] of Object.entries(drumTracks)) {
        if (element.startsWith('_') || !(buf instanceof Float32Array)) continue;
        for (let i = muteStart; i < buf.length; i++) {
          if (i < muteStart + fadeSamples) {
            buf[i] *= 1.0 - (i - muteStart) / fadeSamples;
          } else {
            buf[i] = 0;
          }
        }
      }

      // Mute harmonic tracks
      const harmonicBufs = [chordTrack, bassTrack, melodyTrack, arpTrack, counterMelodyTrack, padTrack];
      for (const buf of harmonicBufs) {
        if (!buf) continue;
        for (let i = muteStart; i < buf.length; i++) {
          if (i < muteStart + fadeSamples) {
            buf[i] *= 1.0 - (i - muteStart) / fadeSamples;
          } else {
            buf[i] = 0;
          }
        }
      }
    }

    return {
      name: sectionName,
      bars: barsPerSection,
      duration: barsPerSection * this.barDuration,
      intensity,
      drums: drumTracks,
      chords: chordTrack,
      bass: bassTrack,
      melody: melodyTrack,
      counterMelody: counterMelodyTrack,
      arp: arpTrack,
      pad: padTrack,
      // Energy data for section-aware mixing
      energyCurve: sectionEnergy || [],
      // Metadata for evaluation
      variation,
      _bassNotes: bassNoteLog,
      _progression: progression,
    };
  }

  /**
   * Generate drum audio for a section.
   * Uses humanization engine for velocity variation, swing, and ghost notes.
   * Passion Engine: per-bar energy, drum variation, track activation.
   */
  generateDrumSection(pattern, bars, intensity, sectionName, opts = {}) {
    const { sectionEnergy = null, sectionActivation = null, variation = {} } = opts;
    const totalSteps = bars * 16;
    const stepSamples = durationToSamples(this.stepDuration);
    const totalSamples = totalSteps * stepSamples;

    const tracks = {};

    // Skip drums for intro/breakdown at low intensity
    if (sectionName === 'intro' && intensity < 0.3) {
      return tracks;
    }

    // Max one-shot durations (in seconds) — prevents long loops from stacking
    // Hihat capped to one step so rapid patterns don't overlap
    const MAX_HIT_DURATION = {
      kick: 0.4, snare: 0.25, clap: 0.25, hihat: Math.min(0.1, this.stepDuration * 0.9),
    };

    // Also generate open hi-hat sound for variation
    let openHatSound = null;

    // Generate each drum element
    for (const [element, steps] of Object.entries(pattern)) {
      const buffer = new Float32Array(totalSamples);

      // Use catalog sample if resolved, otherwise synthesize
      let hitSound;
      if (this._resolvedSamples[element]) {
        let audio = this._resolvedSamples[element].audio;
        const isGenerated = this._resolvedSamples[element].sample.source === 'generated';
        // Isolate first hit from imported samples only — generated one-shots are already clean.
        // findFirstHitEnd misreads harmonic complexity in synthesized sounds as second onsets.
        if (!isGenerated) {
          const maxSamples = Math.floor((MAX_HIT_DURATION[element] || 0.3) * SAMPLE_RATE);
          const cutPoint = findFirstHitEnd(audio, maxSamples);
          if (audio.length > cutPoint) {
            const fadeLen = Math.min(Math.floor(SAMPLE_RATE * 0.02), Math.floor(cutPoint * 0.1));
            const truncated = new Float32Array(cutPoint);
            for (let i = 0; i < cutPoint; i++) {
              let gain = 1.0;
              if (i >= cutPoint - fadeLen) gain = (cutPoint - i) / fadeLen;
              truncated[i] = audio[i] * gain;
            }
            audio = truncated;
          }
        } else {
          // Generated samples: just enforce max duration
          const maxSamples = Math.floor((MAX_HIT_DURATION[element] || 0.3) * SAMPLE_RATE);
          if (audio.length > maxSamples) {
            audio = audio.slice(0, maxSamples);
          }
        }
        hitSound = normalizeSample(audio, 0.9);
      } else {
        switch (element) {
          case 'kick':  hitSound = generateKick(); break;
          case 'snare': hitSound = generateSnare(); break;
          case 'clap':  hitSound = generateClap(); break;
          case 'hihat': hitSound = generateHiHat({ open: false }); break;
          default: continue;
        }
      }

      // Generate open hi-hat for variation (used when addOpenHat is set)
      if (element === 'hihat' && !openHatSound) {
        openHatSound = this._resolvedSamples['hihat']
          ? hitSound // Use same sample for catalog hats
          : generateHiHat({ open: true });
      }

      if (this.humanize) {
        // Humanized path: apply swing, velocity variation, ghost notes, micro-timing
        for (let bar = 0; bar < bars; bar++) {
          // Per-bar energy from curve
          const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;

          // Check track activation for this bar
          if (sectionActivation && sectionActivation[bar]) {
            const activation = sectionActivation[bar][element];
            if (activation && !activation.active) continue; // Skip inactive bars
          }

          // Variate drum pattern per bar (fills, ghost notes, open hats)
          const variedPattern = variateDrumPattern(
            steps.slice(0, 16), bar, bars, barEnergy, element
          );

          const events = humanizePattern(variedPattern, stepSamples, this.genre);

          // Use open hat sound for variation on later verses
          const useOpenHat = element === 'hihat' && variation.addOpenHat && bar % 2 === 1;
          const sound = useOpenHat && openHatSound ? openHatSound : hitSound;

          // Section progress for dynamic swell
          const sectionProgress = bars > 1 ? bar / (bars - 1) : 0.5;
          const swellMul = dynamicSwell(sectionName, sectionProgress);

          for (const event of events) {
            const globalOffset = bar * 16 * stepSamples + event.offset;
            if (globalOffset >= 0 && globalOffset < totalSamples) {
              // Apply genre velocity curve, dynamic swell, and energy
              let gain = applyVelocityCurve(event.velocity, this.genre, element) * swellMul * barEnergy;
              if (sectionActivation && sectionActivation[bar]?.[element]) {
                gain *= sectionActivation[bar][element].gain;
              }
              WavWriter.overlay(buffer, sound, Math.floor(globalOffset), gain);
            }
          }
        }
      } else {
        // Original path: straight timing
        for (let step = 0; step < totalSteps; step++) {
          const patternStep = step % 16;
          const velocity = steps[patternStep] || 0;

          if (velocity > 0) {
            const gain = velocity * intensity;
            const offset = step * stepSamples;
            WavWriter.overlay(buffer, hitSound, offset, gain);
          }
        }
      }

      tracks[element] = buffer;
    }

    return tracks;
  }

  /**
   * Generate chord/pad audio for a section.
   */
  generateChordSection(progression, bars, intensity, sectionName, opts = {}) {
    const { sectionEnergy = null, harmonicRhythmType = 'whole' } = opts;
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    // Build chord schedule from harmonic rhythm
    const harmonicBeats = getHarmonicRhythm(harmonicRhythmType, progression.length);
    const chordSchedule = []; // [{ chord, startBeat, durationBeats }]
    let beatCursor = 0;
    for (let ci = 0; ci < progression.length; ci++) {
      chordSchedule.push({
        chord: progression[ci],
        startBeat: beatCursor,
        durationBeats: harmonicBeats[ci],
      });
      beatCursor += harmonicBeats[ci];
    }
    const totalChordBeats = beatCursor;

    // Skip chords for some sections
    if (sectionName === 'breakdown' && intensity < 0.3) return null;

    const resolved = this._resolvedSamples['pad'];

    // Helper: get chord for a given beat position using harmonic rhythm schedule
    const getChordAtBeat = (beat) => {
      const cycleBeat = beat % totalChordBeats;
      for (const entry of chordSchedule) {
        if (cycleBeat >= entry.startBeat && cycleBeat < entry.startBeat + entry.durationBeats) {
          return entry.chord;
        }
      }
      return chordSchedule[0].chord;
    };

    if (resolved) {
      // Use catalog pad sample, pitch-shifted per chord
      const baseSample = resolved.audio;
      const baseKey = resolved.sample.key;

      // Fade-in to smooth rhythmic transients (strumming, etc.)
      const fadeInSamples = Math.floor(SAMPLE_RATE * 0.05);

      for (let bar = 0; bar < bars; bar++) {
        const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;
        const chord = getChordAtBeat(bar * 4); // 4 beats per bar

        let audio = baseKey ? transposeSample(baseSample, baseKey, chord.root) : baseSample;
        audio = fitToLength(audio, barSamples);
        audio = normalizeSample(audio, 0.3 * barEnergy);

        // Apply fade-in to prevent sharp attacks from loops
        for (let i = 0; i < Math.min(fadeInSamples, audio.length); i++) {
          audio[i] *= i / fadeInSamples;
        }

        WavWriter.overlay(buffer, audio, bar * barSamples, 1.0);
      }
    } else {
      // Synthesis fallback — respects harmonic rhythm
      const beatSamples = durationToSamples(this.beatDuration);
      const totalBeats = bars * 4;

      for (let beat = 0; beat < totalBeats; ) {
        const chord = getChordAtBeat(beat);
        const bar = Math.floor(beat / 4);
        const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;

        // Find how many beats this chord lasts from current position
        const cycleBeat = beat % totalChordBeats;
        let chordDurationBeats = 4; // default
        for (const entry of chordSchedule) {
          if (cycleBeat >= entry.startBeat && cycleBeat < entry.startBeat + entry.durationBeats) {
            chordDurationBeats = entry.startBeat + entry.durationBeats - cycleBeat;
            break;
          }
        }
        // Don't exceed section boundary
        chordDurationBeats = Math.min(chordDurationBeats, totalBeats - beat);

        const chordDuration = chordDurationBeats * this.beatDuration;

        const padPreset = SYNTH_PRESETS[this.genre]?.pad || SYNTH_PRESETS.pop.pad;
        const padAudio = generatePad(chord.notes, {
          duration: chordDuration,
          voices: padPreset.voices,
          detuneSpread: padPreset.detuneSpread,
          gain: padPreset.gain * barEnergy,
          attack: sectionName === 'intro' ? Math.max(padPreset.attack, 0.5) : padPreset.attack,
          decay: padPreset.decay || 0.2,
          sustain: padPreset.sustain || 0.6,
          release: padPreset.release || 0.3,
          filterCutoff: padPreset.filterCutoff + 2000 * barEnergy,
        });

        WavWriter.overlay(buffer, padAudio, beat * beatSamples, 1.0);
        beat += chordDurationBeats;
      }
    }

    return buffer;
  }

  /**
   * Generate a dedicated pad track — sustained textural layer distinct from chords.
   * Higher octave, slower attack, darker cutoff, softer gain than the chord track.
   */
  generatePadSection(progression, bars, intensity, sectionName, opts = {}) {
    const { sectionEnergy = null, harmonicRhythmType = 'whole' } = opts;
    const barSamples = durationToSamples(this.barDuration);
    const beatSamples = durationToSamples(this.beatDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    const padPreset = SYNTH_PRESETS[this.genre]?.pad || SYNTH_PRESETS.pop.pad;

    // Pad-specific modifications: darker, wider, softer than chord track
    const padAttack = Math.max(padPreset.attack, 0.3); // Slower attack
    const padCutoff = padPreset.filterCutoff * 0.7;    // Darker
    const padDetune = padPreset.detuneSpread * 1.2;    // Wider detuning

    // Build chord schedule from harmonic rhythm
    const harmonicBeats = getHarmonicRhythm(harmonicRhythmType, progression.length);
    const totalChordBeats = harmonicBeats.reduce((a, b) => a + b, 0);
    const chordSchedule = [];
    let beatCursor = 0;
    for (let ci = 0; ci < progression.length; ci++) {
      chordSchedule.push({
        chord: progression[ci],
        startBeat: beatCursor,
        durationBeats: harmonicBeats[ci],
      });
      beatCursor += harmonicBeats[ci];
    }

    const totalBeats = bars * 4;

    for (let beat = 0; beat < totalBeats; ) {
      const info = getChordAtBeat(progression, beat, harmonicBeats);
      const chord = info.chord;
      const bar = Math.floor(beat / 4);
      const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;

      // Find how many beats this chord lasts from current position
      const cycleBeat = beat % totalChordBeats;
      let chordDurationBeats = 4;
      for (const entry of chordSchedule) {
        if (cycleBeat >= entry.startBeat && cycleBeat < entry.startBeat + entry.durationBeats) {
          chordDurationBeats = entry.startBeat + entry.durationBeats - cycleBeat;
          break;
        }
      }
      chordDurationBeats = Math.min(chordDurationBeats, totalBeats - beat);
      const chordDuration = chordDurationBeats * this.beatDuration;

      // Shift notes up one octave for register separation from chords
      const padNotes = chord.notes.map(note => {
        const match = note.match(/^([A-G][#b]?)(\d)$/);
        if (!match) return note;
        return `${match[1]}${parseInt(match[2]) + 1}`;
      });

      const padAudio = generatePad(padNotes, {
        duration: chordDuration,
        voices: padPreset.voices,
        detuneSpread: padDetune,
        gain: padPreset.gain * 0.6 * barEnergy, // Softer — background texture
        attack: padAttack,
        decay: padPreset.decay || 0.2,
        sustain: padPreset.sustain || 0.6,
        release: padPreset.release || 0.3,
        filterCutoff: padCutoff + 1000 * barEnergy,
      });

      WavWriter.overlay(buffer, padAudio, beat * beatSamples, 1.0);
      beat += chordDurationBeats;
    }

    return buffer;
  }

  /**
   * Generate bass line audio for a section.
   */
  generateBassSection(progression, bars, intensity, sectionName, opts = {}) {
    const { sectionEnergy = null, variation = {}, harmonicRhythmType = 'whole' } = opts;
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    if (sectionName === 'intro' && intensity < 0.5) return null;

    const beatSamples = durationToSamples(this.beatDuration);

    // Use shared chord-timing utility
    const harmonicBeats = getHarmonicRhythm(harmonicRhythmType, progression.length);

    /**
     * Get a walking bass note (3rd, 5th, or 7th of the chord) for non-root beats.
     */
    const getWalkingBassNote = (chord) => {
      const notes = chord.notes || [];
      if (notes.length < 2) return chord.root;
      // Pick 3rd or 5th (skip root at index 0)
      const choices = notes.slice(1).map(n => n.replace(/\d$/, ''));
      return pick(choices);
    };

    const noteLog = [];
    const resolved = this._resolvedSamples['bass'];

    if (resolved) {
      // Use catalog sample, pitch-shifted per chord root
      let baseSample = resolved.audio;
      const baseKey = resolved.sample.key;
      const noteDurationSamples = durationToSamples(this.beatDuration * 0.9);
      const isGenerated = resolved.sample.source === 'generated';

      // Isolate first hit from imported samples only — generated one-shots are clean.
      if (!isGenerated) {
        const maxBassSamples = Math.floor(SAMPLE_RATE * 0.8);
        const cutPoint = findFirstHitEnd(baseSample, maxBassSamples);
        if (baseSample.length > cutPoint) {
          const fadeLen = Math.min(Math.floor(SAMPLE_RATE * 0.02), Math.floor(cutPoint * 0.1));
          const truncated = new Float32Array(cutPoint);
          for (let i = 0; i < cutPoint; i++) {
            let gain = 1.0;
            if (i >= cutPoint - fadeLen) gain = (cutPoint - i) / fadeLen;
            truncated[i] = baseSample[i] * gain;
          }
          baseSample = truncated;
        }
      }

      for (let bar = 0; bar < bars; bar++) {
        const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;
        const beatPattern = getBassPattern(barEnergy, variation.busierBass);

        for (let beat = 0; beat < 4; beat++) {
          if (beatPattern[beat] > 0) {
            const info = getChordAtBeat(progression, bar * 4 + beat, harmonicBeats);
            const chord = info.chord;

            // Walking bass: on non-root beats at high energy, play chord tones
            let noteRoot = chord.root;
            if (!info.isChordBoundary && (barEnergy > 0.6 || variation.busierBass)) {
              noteRoot = getWalkingBassNote(chord);
            }

            let audio = baseKey ? transposeSample(baseSample, baseKey, noteRoot) : baseSample;
            audio = fitToLength(audio, noteDurationSamples);
            audio = normalizeSample(audio, 0.6 * barEnergy * beatPattern[beat]);
            const offset = bar * barSamples + beat * beatSamples;
            WavWriter.overlay(buffer, audio, offset, 1.0);
            noteLog.push({ beat: bar * 4 + beat, note: noteRoot, chordRoot: chord.root });
          }
        }
      }
    } else {
      // Synthesis fallback
      const bassType = this.genre === 'edm' ? 'reese' :
                       this.genre === 'lofi' ? 'sub' :
                       this.genre === 'rock' ? 'pluck' :
                       this.genre === 'jazz' ? 'pluck' : 'sub';

      for (let bar = 0; bar < bars; bar++) {
        const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;
        const beatPattern = getBassPattern(barEnergy, variation.busierBass);

        for (let beat = 0; beat < 4; beat++) {
          if (beatPattern[beat] > 0) {
            const info = getChordAtBeat(progression, bar * 4 + beat, harmonicBeats);
            const chord = info.chord;

            // Walking bass: on non-root beats at high energy, play chord tones
            let noteRoot = chord.root;
            if (!info.isChordBoundary && (barEnergy > 0.6 || variation.busierBass)) {
              noteRoot = getWalkingBassNote(chord);
            }

            const bassNote = `${noteRoot}2`;
            const bassAudio = generateBass(bassNote, {
              duration: this.beatDuration * 0.9,
              type: bassType,
              gain: 0.6 * barEnergy * beatPattern[beat],
            });
            const offset = bar * barSamples + beat * beatSamples;
            WavWriter.overlay(buffer, bassAudio, offset, 1.0);
            noteLog.push({ beat: bar * 4 + beat, note: noteRoot, chordRoot: chord.root });
          }
        }
      }
    }

    return { buffer, noteLog };
  }

  /**
   * Render melody events to an audio buffer.
   * Shared by primary melody and counter-melody.
   */
  renderMelodyEvents(events, bars, baseGain, sectionName, sectionEnergy, intensity) {
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const stepSamples = durationToSamples(this.stepDuration);
    const buffer = new Float32Array(totalSamples);

    // Use genre preset for synth character
    const preset = SYNTH_PRESETS[this.genre]?.melody || SYNTH_PRESETS.pop.melody;
    const effectiveGain = baseGain > 0 ? baseGain : preset.baseGain;

    for (const event of events) {
      if (!event.note || event.isRest) continue;

      const barIdx = Math.floor(event.stepIndex / 16);
      const barEnergy = sectionEnergy && sectionEnergy[barIdx]
        ? sectionEnergy[barIdx].energy : intensity;

      const rawVelocity = this.humanize
        ? humanizeVelocity(event.velocity, event.stepIndex, { variation: 0.15 })
        : event.velocity;

      const sectionProgress = bars > 1 ? barIdx / (bars - 1) : 0.5;
      const velocity = applyVelocityCurve(rawVelocity, this.genre, 'melody') * dynamicSwell(sectionName, sectionProgress);

      let timingOffset = 0;
      if (this.humanize) {
        timingOffset = applySwing(event.stepIndex, stepSamples, this.genre === 'lofi' ? 0.15 : 0.05);
      }

      const melodyCutoff = this.genre === 'lofi' ? 1500 + 800 * barEnergy :
                           this.genre === 'jazz' ? 2000 + 1000 * barEnergy :
                           this.genre === 'trap' ? 1200 + 800 * barEnergy :
                           this.genre === 'hiphop' ? 1500 + 800 * barEnergy :
                           this.genre === 'edm' ? 3000 + 2000 * barEnergy :
                           2500 + 1500 * barEnergy;

      const noteDuration = (event.duration || 2) * this.stepDuration;

      const noteAudio = generateSynth(event.note, {
        duration: noteDuration,
        waveform: preset.waveform,
        gain: effectiveGain * barEnergy * velocity,
        attack: preset.attack,
        decay: preset.decay,
        sustain: preset.sustain,
        release: preset.release,
        filterCutoff: melodyCutoff,
        vibrato: preset.vibrato,
        vibratoDepth: preset.vibratoDepth,
        osc2Mix: preset.osc2Mix,
        osc2Detune: preset.osc2Detune,
        saturationDrive: preset.saturationDrive,
        saturationMix: preset.saturationMix,
      });

      const offset = event.stepIndex * stepSamples + timingOffset;
      if (offset >= 0 && offset < totalSamples) {
        WavWriter.overlay(buffer, noteAudio, Math.floor(offset), 1.0);
      }
    }

    return buffer;
  }

  /**
   * Generate a melody line for a section.
   * Uses motif-based melody as primary generator, Markov chain as fallback.
   */
  generateMelodySection(progression, bars, intensity, opts = {}) {
    const { sectionName = 'chorus', sectionEnergy = null, variation = {}, occurrence = 1, harmonicRhythmType = 'whole' } = opts;
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);
    const stepSamples = durationToSamples(this.stepDuration);

    // If we have a resolved synth loop sample, use it for the whole section
    const resolved = this._resolvedSamples['synth'];
    if (resolved && resolved.sample.classification === 'loop') {
      const baseSample = resolved.audio;
      const baseKey = resolved.sample.key;
      let audio = baseKey ? transposeSample(baseSample, baseKey, this.key) : baseSample;
      audio = fitToLength(audio, totalSamples);
      audio = normalizeSample(audio, 0.35 * intensity);
      WavWriter.overlay(buffer, audio, 0, 1.0);
      return { buffer, events: [] };
    }

    // Per-note sample-based melody: use imported one-shot synth samples (rhodes, pluck, etc.)
    if (resolved && resolved.sample.classification !== 'loop') {
      const baseSample = resolved.audio;
      const baseKey = resolved.sample.key;

      const melodyEvents = generateMotifMelody({
        key: this.key,
        scaleName: this.genre === 'lofi' ? 'pentatonicMinor' :
                   this.genre === 'edm' ? 'minor' :
                   this.genre === 'hiphop' ? 'pentatonicMinor' :
                   this.genre === 'blues' ? 'blues' : 'major',
        progression,
        bars,
        genre: this.genre,
        sectionName,
        variation,
        seedMotif: this._songSeedMotif || null,
        occurrence,
        harmonicRhythmType,
      });

      for (const event of melodyEvents) {
        if (!event.note || event.isRest) continue;
        const noteDuration = (event.duration || 2) * this.stepDuration;
        const noteSamples = durationToSamples(noteDuration);
        const noteRoot = event.note.replace(/\d$/, '');

        let audio = baseKey ? transposeSample(baseSample, baseKey, noteRoot) : baseSample;
        audio = fitToLength(audio, noteSamples);

        const barIdx = Math.floor(event.stepIndex / 16);
        const barEnergy = sectionEnergy && sectionEnergy[barIdx]
          ? sectionEnergy[barIdx].energy : intensity;
        audio = normalizeSample(audio, 0.40 * barEnergy * (event.velocity || 0.8));

        const offset = event.stepIndex * stepSamples;
        if (offset >= 0 && offset < totalSamples) {
          WavWriter.overlay(buffer, audio, Math.floor(offset), 1.0);
        }
      }

      return { buffer, events: melodyEvents };
    }

    // --- Motif-based melody (primary) ---
    const scaleForGenre = this.genre === 'lofi' ? 'pentatonicMinor' :
                          this.genre === 'edm' ? 'minor' :
                          this.genre === 'hiphop' ? 'pentatonicMinor' :
                          this.genre === 'blues' ? 'blues' : 'major';

    const melodyEvents = generateMotifMelody({
      key: this.key,
      scaleName: scaleForGenre,
      progression,
      bars,
      genre: this.genre,
      sectionName,
      variation,
      seedMotif: this._songSeedMotif || null,
      occurrence,
      harmonicRhythmType,
    });

    const melodyPreset = SYNTH_PRESETS[this.genre]?.melody || SYNTH_PRESETS.pop.melody;
    const renderedBuffer = this.renderMelodyEvents(
      melodyEvents, bars, melodyPreset.baseGain, sectionName, sectionEnergy, intensity
    );
    WavWriter.overlay(buffer, renderedBuffer, 0, 1.0);

    return { buffer, events: melodyEvents };
  }

  /**
   * Generate an arpeggio section with genre-specific variety.
   */
  generateArpSection(progression, bars, intensity, opts = {}) {
    const { sectionEnergy = null } = opts;
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    const cfg = ARP_CONFIGS[this.genre] || ARP_CONFIGS.pop;
    const synthPreset = SYNTH_PRESETS[this.genre]?.arp || SYNTH_PRESETS.pop.arp;

    // Pick config for this section — consistent within section, varies between sections
    const arpPattern = pick(cfg.patterns);
    const noteValue = pick(cfg.noteValues);
    const waveform = pick(cfg.waveforms);
    const octaveUp = pick(cfg.octaveOffset);
    const [gainMin, gainMax] = cfg.gainRange;
    const [filterMin, filterMax] = cfg.filterRange;

    for (let bar = 0; bar < bars; bar++) {
      const barEnergy = sectionEnergy ? sectionEnergy[bar]?.energy ?? intensity : intensity;
      const chordIdx = bar % progression.length;
      const chord = progression[chordIdx];

      // Transpose chord notes to arp register
      const arpNotes = chord.notes.map(n => {
        const match = n.match(/^([A-G][#b]?)(\d)$/);
        return `${match[1]}${parseInt(match[2]) + octaveUp}`;
      });

      // Vary note value on high-energy bars for rhythmic interest
      let barNoteValue = noteValue;
      if (barEnergy > 0.8 && Math.random() < 0.3) {
        const faster = { '1/4': '1/8', '1/8': '1/16', '1/16': '1/32' };
        barNoteValue = faster[noteValue] || noteValue;
      }

      const gain = gainMin + (gainMax - gainMin) * barEnergy;
      const filterCutoff = filterMin + (filterMax - filterMin) * barEnergy;

      const arpAudio = generateArp(arpNotes, {
        bpm: this.bpm,
        noteValue: barNoteValue,
        duration: this.barDuration,
        pattern: arpPattern,
        waveform,
        gain,
        filterCutoff,
        // Synth quality params from genre preset
        voices: synthPreset.voices,
        detuneSpread: synthPreset.detuneSpread,
        filterQ: synthPreset.filterQ,
        filterEnvAmount: synthPreset.filterEnvAmount,
        saturationDrive: synthPreset.saturationDrive,
      });

      WavWriter.overlay(buffer, arpAudio, bar * barSamples, 1.0);
    }

    return buffer;
  }

  /**
   * Return lineage info for the last compose() call.
   * Call after compose() to get sample picks, structure, progressions, etc.
   */
  getLineage() {
    const samples = {};
    for (const [track, { sample }] of Object.entries(this._resolvedSamples)) {
      samples[track] = {
        name: sample.name,
        type: sample.type,
        key: sample.key || null,
        source: sample.source,
        filePath: sample.filePath,
        tags: sample.tags || [],
      };
    }

    const progressions = {};
    if (this._lastProgressions) {
      for (const [section, prog] of Object.entries(this._lastProgressions)) {
        progressions[section] = {
          name: prog.name,
          emotion: prog.emotion,
          chords: prog.chords.map(c => {
            let label = `${c.root}${c.type}`;
            if (c.borrowed) label += ' (borrowed)';
            if (c.secondaryDominant) label += ` (V/${c.resolvesTo})`;
            return label;
          }),
        };
      }
    }

    return {
      key: this.key,
      bpm: this.bpm,
      genre: this.genre,
      structure: this._lastStructure || [],
      drumPattern: this.getDrumPattern(),
      samples,
      progressions,
      melodyEngine: 'motif-melody (synthesized)',
      arpEngine: 'generateArp (synthesized)',
    };
  }

  // ─── Helper methods ───────────────────────────────────────────

  getProgressionStyle() {
    const genreMap = {
      pop: 'pop', rock: 'rock', edm: 'edm', lofi: 'lofi',
      hiphop: 'emotional', jazz: 'jazz', blues: 'blues',
      dark: 'dark', trap: 'dark',
    };
    return genreMap[this.genre] || 'pop';
  }

  getDrumPattern() {
    const genreMap = {
      pop: 'basic', rock: 'basic', edm: 'house', lofi: 'lofi',
      hiphop: 'hiphop', trap: 'trap', dnb: 'dnb', house: 'house',
      jazz: 'jazz',
    };
    return genreMap[this.genre] || 'basic';
  }

  getSectionBars(sectionName) {
    const barCounts = {
      intro: 4, verse: 8, chorus: 8, bridge: 4,
      buildup: 4, drop: 8, breakdown: 4, outro: 4,
    };
    return barCounts[sectionName] || 4;
  }

  getSectionIntensity(sectionName) {
    const intensities = {
      intro: 0.3, verse: 0.6, chorus: 0.9, bridge: 0.5,
      buildup: 0.7, drop: 1.0, breakdown: 0.3, outro: 0.4,
    };
    return intensities[sectionName] || 0.5;
  }
}
