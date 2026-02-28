/**
 * Mixer - takes a composed arrangement and renders it to a final WAV file.
 *
 * Handles:
 * - Per-track gain/pan
 * - Section sequencing
 * - Master bus processing (limiting, EQ)
 * - Stereo rendering
 * - WAV export
 */

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { WavWriter } from './utils/wav-writer.js';
import { durationToSamples } from './utils/music-theory.js';

// Default mix levels per instrument type
const DEFAULT_LEVELS = {
  kick:   { gain: 0.85, pan: 0.0  },
  snare:  { gain: 0.75, pan: 0.0  },
  clap:   { gain: 0.65, pan: 0.0  },
  hihat:  { gain: 0.45, pan: 0.2  },
  bass:   { gain: 0.80, pan: 0.0  },
  chords: { gain: 0.40, pan: -0.1 },
  melody: { gain: 0.50, pan: 0.15 },
  arp:    { gain: 0.35, pan: -0.2 },
  pad:    { gain: 0.35, pan: 0.0  },
};

export class Mixer {
  constructor(opts = {}) {
    this.sampleRate = opts.sampleRate || 44100;
    this.channels = 2; // Stereo
    this.levels = { ...DEFAULT_LEVELS, ...opts.levels };
    this.masterGain = opts.masterGain || 0.85;
  }

  /**
   * Render a composed arrangement to stereo audio buffers.
   * @param {Object} arrangement - Output from Composer.compose()
   * @returns {{ left: Float32Array, right: Float32Array }}
   */
  render(arrangement) {
    const totalSamples = arrangement.totalSamples;
    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);

    let sectionOffset = 0;

    for (const section of arrangement.sections) {
      const sectionSamples = durationToSamples(section.duration);

      console.log(`   Mixing: ${section.name} (${section.bars} bars, intensity: ${section.intensity})`);

      // Mix drum tracks
      if (section.drums) {
        for (const [element, buffer] of Object.entries(section.drums)) {
          if (buffer) {
            const level = this.levels[element] || { gain: 0.5, pan: 0 };
            this.mixTrackStereo(left, right, buffer, sectionOffset, level.gain, level.pan);
          }
        }
      }

      // Mix chord/pad track
      if (section.chords) {
        const level = this.levels.chords;
        this.mixTrackStereo(left, right, section.chords, sectionOffset, level.gain, level.pan);
      }

      // Mix bass track
      if (section.bass) {
        const level = this.levels.bass;
        this.mixTrackStereo(left, right, section.bass, sectionOffset, level.gain, level.pan);
      }

      // Mix melody track
      if (section.melody) {
        const level = this.levels.melody;
        this.mixTrackStereo(left, right, section.melody, sectionOffset, level.gain, level.pan);
      }

      // Mix arp track
      if (section.arp) {
        const level = this.levels.arp;
        this.mixTrackStereo(left, right, section.arp, sectionOffset, level.gain, level.pan);
      }

      sectionOffset += sectionSamples;
    }

    // Master bus processing
    this.applyMasterBus(left, right);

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
   * Apply master bus processing (limiting, soft clip).
   */
  applyMasterBus(left, right) {
    // Find peak level
    let peak = 0;
    for (let i = 0; i < left.length; i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }

    // Normalize if peak exceeds threshold, then apply master gain
    const normalizeGain = peak > 1.0 ? (0.95 / peak) : 1.0;
    const totalGain = normalizeGain * this.masterGain;

    for (let i = 0; i < left.length; i++) {
      // Apply gain
      left[i] *= totalGain;
      right[i] *= totalGain;

      // Soft clip (tanh limiter)
      left[i] = Math.tanh(left[i] * 1.2) / 1.2;
      right[i] = Math.tanh(right[i] * 1.2) / 1.2;
    }

    console.log(`   Master bus: peak=${peak.toFixed(3)}, normalize=${normalizeGain.toFixed(3)}`);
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
