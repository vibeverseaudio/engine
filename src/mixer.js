/**
 * Mixer - takes a composed arrangement and renders it to a final WAV file.
 *
 * Handles:
 * - Per-track gain/pan/EQ
 * - Reverb and delay sends (genre-aware presets)
 * - Section sequencing
 * - Master bus processing (EQ, compression, soft clip)
 * - Stereo rendering
 * - WAV export
 */

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { WavWriter } from './utils/wav-writer.js';
import { durationToSamples } from './utils/music-theory.js';
import { plateReverb, stereoDelay, compressor, eq3Band, saturation, chorus, bitcrusher, sidechainCompress, brickwallLimiter } from './effects.js';
import { resolveTrackEffects } from './genre-presets.js';

// Default mix levels per instrument type
const DEFAULT_LEVELS = {
  kick:   { gain: 0.80, pan: 0.0  },
  snare:  { gain: 0.72, pan: 0.0  },
  clap:   { gain: 0.65, pan: 0.0  },
  hihat:  { gain: 0.45, pan: 0.2  },
  bass:   { gain: 0.75, pan: 0.0  },
  chords: { gain: 0.42, pan: -0.1 },
  melody: { gain: 0.52, pan: 0.15 },
  arp:    { gain: 0.40, pan: -0.2 },
  pad:    { gain: 0.40, pan: 0.0  },
};

// ─── Per-track send levels ───────────────────────────────────

const TRACK_SENDS = {
  kick:   { reverb: 0.0,  delay: 0.0,  eq: { lowGain: 3, midGain: 0, highGain: -2 } },
  snare:  { reverb: 0.10, delay: 0.0,  eq: { lowGain: 0, midGain: 2, highGain: 0 } },
  clap:   { reverb: 0.10, delay: 0.0,  eq: { lowGain: 0, midGain: 2, highGain: 0 } },
  hihat:  { reverb: 0.0,  delay: 0.0,  eq: { lowGain: -2, midGain: 0, highGain: 2 } },
  bass:   { reverb: 0.0,  delay: 0.0,  eq: { lowGain: 2, midGain: 0, highGain: -3 } },
  chords: { reverb: 0.20, delay: 0.05, eq: { lowGain: -3, midGain: 0, highGain: 1 } },
  melody: { reverb: 0.15, delay: 0.08, eq: { lowGain: -2, midGain: 1, highGain: 2 } },
  pad:    { reverb: 0.25, delay: 0.0,  eq: { lowGain: -3, midGain: -1, highGain: 1 } },
  arp:    { reverb: 0.12, delay: 0.06, eq: { lowGain: -4, midGain: 0, highGain: 2 } },
};

// ─── Genre-aware effect presets ──────────────────────────────

const GENRE_PRESETS = {
  lofi: {
    reverb: { decay: 0.6, damping: 0.7, wet: 0.35, predelay: 25 },
    delay:  { time: 0.2, feedback: 0.12, wet: 0.12, pingPong: false },
    masterEq: { lowGain: 1, midGain: 0, highGain: -2 },
  },
  edm: {
    reverb: { decay: 0.4, damping: 0.3, wet: 0.25, predelay: 10 },
    delay:  { time: 0.375, feedback: 0.18, wet: 0.15, pingPong: true },
    masterEq: { lowGain: 2, midGain: -1, highGain: 2 },
  },
  hiphop: {
    reverb: { decay: 0.4, damping: 0.6, wet: 0.2, predelay: 15 },
    delay:  { time: 0.3, feedback: 0.1, wet: 0.08, pingPong: false },
    masterEq: { lowGain: 3, midGain: 0, highGain: 0 },
  },
  pop: {
    reverb: { decay: 0.65, damping: 0.4, wet: 0.3, predelay: 20 },
    delay:  { time: 0.33, feedback: 0.15, wet: 0.12, pingPong: true },
    masterEq: { lowGain: 1, midGain: 0, highGain: 1.5 },
  },
  trap: {
    reverb: { decay: 0.5, damping: 0.5, wet: 0.25, predelay: 10 },
    delay:  { time: 0.25, feedback: 0.12, wet: 0.1, pingPong: true },
    masterEq: { lowGain: 3, midGain: -1, highGain: 1 },
  },
  rock: {
    reverb: { decay: 0.5, damping: 0.4, wet: 0.25, predelay: 15 },
    delay:  { time: 0.3, feedback: 0.15, wet: 0.1, pingPong: false },
    masterEq: { lowGain: 2, midGain: 1, highGain: 0 },
  },
  house: {
    reverb: { decay: 0.45, damping: 0.35, wet: 0.25, predelay: 10 },
    delay:  { time: 0.375, feedback: 0.15, wet: 0.12, pingPong: true },
    masterEq: { lowGain: 2, midGain: 0, highGain: 1 },
  },
  dnb: {
    reverb: { decay: 0.35, damping: 0.3, wet: 0.2, predelay: 8 },
    delay:  { time: 0.25, feedback: 0.12, wet: 0.1, pingPong: true },
    masterEq: { lowGain: 2, midGain: 1, highGain: 1 },
  },
  jazz: {
    reverb: { decay: 0.65, damping: 0.5, wet: 0.3, predelay: 20 },
    delay:  { time: 0.33, feedback: 0.1, wet: 0.08, pingPong: false },
    masterEq: { lowGain: 1, midGain: 1, highGain: 0 },
  },
};

const DEFAULT_PRESET = GENRE_PRESETS.pop;

export class Mixer {
  constructor(opts = {}) {
    this.sampleRate = opts.sampleRate || 44100;
    this.channels = 2; // Stereo
    this.levels = { ...DEFAULT_LEVELS, ...opts.levels };
    this.masterGain = opts.masterGain || 0.85;
    this.genre = opts.genre || null;
    this.trackEffects = opts.trackEffects || {};   // { trackName: { compressor: {enabled,..}, saturation: {..}, ... } }
    this.masterEffects = opts.masterEffects || {};  // { eq: {enabled,..}, compressor: {..} }
  }

  /**
   * Render a composed arrangement to stereo audio buffers.
   * @param {Object} arrangement - Output from Composer.compose()
   * @returns {{ left: Float32Array, right: Float32Array }}
   */
  render(arrangement) {
    const totalSamples = arrangement.totalSamples;
    const genre = this.genre || arrangement.genre || 'pop';
    const preset = GENRE_PRESETS[genre] || DEFAULT_PRESET;
    const effectiveTrackEffects = resolveTrackEffects(genre, this.trackEffects);

    // Phase 1: Flatten all tracks across sections into full-length buffers
    const trackBuffers = {};
    let sectionOffset = 0;

    for (const section of arrangement.sections) {
      const sectionSamples = durationToSamples(section.duration);
      console.log(`   Mixing: ${section.name} (${section.bars} bars, intensity: ${section.intensity})`);

      // Drums
      if (section.drums) {
        for (const [element, buffer] of Object.entries(section.drums)) {
          // Skip internal metadata keys (e.g. _transition, _transitionOffsetBeats)
          if (element.startsWith('_')) continue;
          if (buffer) {
            if (!trackBuffers[element]) trackBuffers[element] = new Float32Array(totalSamples);
            WavWriter.overlay(trackBuffers[element], buffer, sectionOffset, 1.0);
          }
        }
      }

      // Harmonic tracks
      const harmonicTracks = {
        chords: section.chords,
        bass: section.bass,
        melody: section.melody,
        arp: section.arp,
        pad: section.pad,
      };
      for (const [name, buffer] of Object.entries(harmonicTracks)) {
        if (buffer) {
          if (!trackBuffers[name]) trackBuffers[name] = new Float32Array(totalSamples);
          WavWriter.overlay(trackBuffers[name], buffer, sectionOffset, 1.0);
        }
      }

      // Mix transition audio (noise risers, snare rolls) at end of section
      if (section.drums?._transition instanceof Float32Array) {
        const transAudio = section.drums._transition;
        const transOffset = sectionOffset + sectionSamples - transAudio.length;
        if (transOffset >= 0) {
          if (!trackBuffers.snare) trackBuffers.snare = new Float32Array(totalSamples);
          WavWriter.overlay(trackBuffers.snare, transAudio, transOffset, 0.5);
        }
      }

      sectionOffset += sectionSamples;
    }

    // Phase 2: Per-track EQ + build reverb/delay send buses
    const reverbBus = new Float32Array(totalSamples);
    const delayBus = new Float32Array(totalSamples);
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);

    for (const [trackName, buffer] of Object.entries(trackBuffers)) {
      const sends = TRACK_SENDS[trackName] || { reverb: 0.0, delay: 0.0, eq: {} };
      const level = this.levels[trackName] || { gain: 0.5, pan: 0 };
      const fx = effectiveTrackEffects[trackName] || {};

      // Per-track EQ: merge genre preset eq with TRACK_SENDS eq
      let processed = buffer;
      if (fx.eq?.enabled === false) {
        // Skip EQ
      } else {
        const eqParams = { ...sends.eq, ...fx.eq };
        if (eqParams.lowGain || eqParams.midGain || eqParams.highGain) {
          processed = eq3Band(buffer, eqParams);
        }
      }

      // Per-track compressor
      if (fx.compressor?.enabled) {
        processed = compressor(processed, fx.compressor);
      }

      // Per-track saturation
      if (fx.saturation?.enabled) {
        processed = saturation(processed, fx.saturation);
      }

      // Per-track chorus
      if (fx.chorus?.enabled) {
        processed = chorus(processed, fx.chorus);
      }

      // Per-track bitcrusher
      if (fx.bitcrusher?.enabled) {
        processed = bitcrusher(processed, fx.bitcrusher);
      }

      // Sidechain compression (duck against kick)
      if (fx.sidechain?.enabled && trackBuffers.kick && trackName !== 'kick') {
        processed = sidechainCompress(processed, trackBuffers.kick, fx.sidechain);
      }

      // Add to reverb send bus — honor send level overrides from genre presets
      const reverbSend = fx.reverb?.enabled === false ? 0
        : fx.reverb?.sendLevel ?? sends.reverb;
      if (reverbSend > 0) {
        for (let i = 0; i < totalSamples; i++) {
          reverbBus[i] += processed[i] * reverbSend;
        }
      }

      // Add to delay send bus — honor send level overrides from genre presets
      const delaySend = fx.delay?.enabled === false ? 0
        : fx.delay?.sendLevel ?? sends.delay;
      if (delaySend > 0) {
        for (let i = 0; i < totalSamples; i++) {
          delayBus[i] += processed[i] * delaySend;
        }
      }

      // Mix dry signal to stereo
      this.mixTrackStereo(left, right, processed, 0, level.gain, level.pan);
    }

    // Phase 3: Process send effects and add to mix
    console.log(`   Effects: ${genre} preset (reverb decay=${preset.reverb.decay}, delay time=${preset.delay.time}s)`);

    const reverbReturn = plateReverb(reverbBus, preset.reverb);
    const delayReturn = stereoDelay(delayBus, preset.delay);

    for (let i = 0; i < totalSamples; i++) {
      // Reverb return — true stereo from plate reverb
      left[i] += reverbReturn.left[i] * 0.7;
      right[i] += reverbReturn.right[i] * 0.7;
      // Delay return
      left[i] += delayReturn[i] * 0.35;
      right[i] += delayReturn[i] * 0.35;
    }

    // Phase 4: Master bus processing
    this.applyMasterBus(left, right, preset, genre);

    return { left, right };
  }

  /**
   * Mix a mono track into stereo buffers with gain and pan.
   * Pan: -1.0 (full left) to 1.0 (full right)
   */
  mixTrackStereo(left, right, source, offset, gain, pan) {
    // Constant power panning
    const angle = (pan + 1) * Math.PI / 4; // 0 to PI/2
    const leftGain = gain * Math.cos(angle);
    const rightGain = gain * Math.sin(angle);

    for (let i = 0; i < source.length && (i + offset) < left.length; i++) {
      left[i + offset] += source[i] * leftGain;
      right[i + offset] += source[i] * rightGain;
    }
  }

  /**
   * Apply master bus processing: normalize → EQ → compression → soft clip → final normalize.
   */
  applyMasterBus(left, right, preset, genre) {
    // 1. Normalize peaks
    let peak = 0;
    for (let i = 0; i < left.length; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const normalizeGain = peak > 1.0 ? (0.95 / peak) : 1.0;
    const totalGain = normalizeGain * this.masterGain;

    for (let i = 0; i < left.length; i++) {
      left[i] *= totalGain;
      right[i] *= totalGain;
    }

    // 2. Master EQ
    const masterEq = preset.masterEq || {};
    const eqLeft = eq3Band(left, masterEq);
    const eqRight = eq3Band(right, masterEq);

    // 3. Master compression (glue compressor)
    const compLeft = compressor(eqLeft, {
      threshold: -6,
      ratio: 2,
      attack: 30,
      release: 100,
      makeupGain: 1.5,
    });
    const compRight = compressor(eqRight, {
      threshold: -6,
      ratio: 2,
      attack: 30,
      release: 100,
      makeupGain: 1.5,
    });

    // 4. Soft clip (skip for clean genres that rely on per-track coloration)
    const cleanGenres = ['jazz', 'pop', 'lofi'];
    if (!cleanGenres.includes(genre)) {
      for (let i = 0; i < left.length; i++) {
        left[i] = Math.tanh(compLeft[i] * 1.1) / 1.1;
        right[i] = Math.tanh(compRight[i] * 1.1) / 1.1;
      }
    } else {
      for (let i = 0; i < left.length; i++) {
        left[i] = compLeft[i];
        right[i] = compRight[i];
      }
    }

    // 4b. Brick-wall limiter (ceiling=0.98, prevents any clipping)
    const limitedLeft = brickwallLimiter(left, { ceiling: 0.98 });
    const limitedRight = brickwallLimiter(right, { ceiling: 0.98 });
    for (let i = 0; i < left.length; i++) {
      left[i] = limitedLeft[i];
      right[i] = limitedRight[i];
    }

    // 5. Final normalize to 0.95 peak
    let finalPeak = 0;
    for (let i = 0; i < left.length; i++) {
      finalPeak = Math.max(finalPeak, Math.abs(left[i]), Math.abs(right[i]));
    }
    if (finalPeak > 0) {
      const finalGain = 0.95 / finalPeak;
      for (let i = 0; i < left.length; i++) {
        left[i] *= finalGain;
        right[i] *= finalGain;
      }
    }

    console.log(`   Master bus: peak=${peak.toFixed(3)}, normalize=${normalizeGain.toFixed(3)}, finalPeak=${finalPeak.toFixed(3)}`);
  }

  /**
   * Export the rendered audio to a WAV file.
   * @param {{ left: Float32Array, right: Float32Array }} audio
   * @param {string} outputPath - Path for the output WAV file
   */
  async exportWav(audio, outputPath) {
    const writer = new WavWriter(this.sampleRate, this.channels);
    const wavBuffer = writer.encode([audio.left, audio.right]);

    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, wavBuffer);

    const fileSizeMB = (wavBuffer.length / (1024 * 1024)).toFixed(2);
    const durationSec = (audio.left.length / this.sampleRate).toFixed(1);
    console.log(`   Exported: ${outputPath} (${fileSizeMB} MB, ${durationSec}s)`);

    return { path: outputPath, size: wavBuffer.length, duration: parseFloat(durationSec) };
  }

  /**
   * Export individual stems (separated tracks) for DAW import.
   */
  async exportStems(arrangement, outputDir) {
    await mkdir(outputDir, { recursive: true });
    const writer = new WavWriter(this.sampleRate, 1); // Mono stems
    const stems = [];

    let sectionOffset = 0;
    const totalSamples = arrangement.totalSamples;

    // Collect all track names across sections
    const trackBuffers = {};

    for (const section of arrangement.sections) {
      const sectionSamples = durationToSamples(section.duration);

      // Drum stems
      if (section.drums) {
        for (const [element, buffer] of Object.entries(section.drums)) {
          // Skip internal metadata keys (e.g. _transition, _transitionOffsetBeats)
          if (element.startsWith('_')) continue;
          if (!trackBuffers[element]) trackBuffers[element] = new Float32Array(totalSamples);
          WavWriter.overlay(trackBuffers[element], buffer, sectionOffset, 1.0);
        }
      }

      // Harmonic stems
      const harmonicTracks = { chords: section.chords, bass: section.bass, melody: section.melody, arp: section.arp };
      for (const [name, buffer] of Object.entries(harmonicTracks)) {
        if (buffer) {
          if (!trackBuffers[name]) trackBuffers[name] = new Float32Array(totalSamples);
          WavWriter.overlay(trackBuffers[name], buffer, sectionOffset, 1.0);
        }
      }

      sectionOffset += sectionSamples;
    }

    // Export each stem
    for (const [name, buffer] of Object.entries(trackBuffers)) {
      const stemPath = join(outputDir, `${name}.wav`);
      const wavBuffer = writer.encode(buffer);
      await writeFile(stemPath, wavBuffer);
      stems.push({ name, path: stemPath, size: wavBuffer.length });
      console.log(`   Stem: ${stemPath}`);
    }

    return stems;
  }
}
