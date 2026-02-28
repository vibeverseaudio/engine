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
  SAMPLE_RATE,
} from './generator.js';

import { WavWriter } from './utils/wav-writer.js';
import { MarkovMelody } from './composition/markov-melody.js';
import { humanizePattern, humanizeVelocity, applySwing } from './composition/humanize.js';
import { loadSampleAudio, transposeSample, fitToLength, normalizeSample, clearCache } from './sample-loader.js';
import { similarity } from './analysis/sample-similarity.js';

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
  dnb: {
    kick:  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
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

    // Only consider imported samples
    const imported = this.catalog.samples.filter(s => s.source === 'imported');
    if (imported.length === 0) return;

    // Map track types to compatible sample types
    const TYPE_ALIASES = {
      kick:  ['kick', 'drums'],
      snare: ['snare', 'drums'],
      hihat: ['hihat', 'drums', 'percussion'],
      clap:  ['clap', 'drums', 'percussion'],
      bass:  ['bass'],
      synth: ['synth', 'keys', 'guitar', 'lead', 'pluck'],
      pad:   ['pad', 'strings', 'atmosphere', 'ambient', 'chord'],
    };

    const trackTypes = ['kick', 'snare', 'hihat', 'clap', 'bass', 'synth', 'pad'];

    const loadTasks = trackTypes.map(async (trackType) => {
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
          const candidates = imported.filter(s => aliases.includes(s.type) && s.id !== kitSampleId);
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
        const candidates = imported.filter(s => aliases.includes(s.type));
        if (candidates.length === 0) return;

        // Score candidates with random base for variety
        const isDrum = ['kick', 'snare', 'hihat', 'clap'].includes(trackType);
        const scored = candidates.map(s => {
          let score = Math.random() * 2; // Random base so equal-scoring samples vary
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
        } catch (err) {
          console.warn(`   Warning: Failed to load ${trackType} sample: ${err.message}`);
        }
      }
    });

    await Promise.all(loadTasks);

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

    // Select chord progression
    const progressionStyle = this.getProgressionStyle();
    const progression = getProgression(this.key, progressionStyle);
    console.log(`   Chord progression: ${progression.map(c => `${c.root}${c.type}`).join(' → ')}`);

    // Get song structure
    const sections = STRUCTURES[this.structure] || STRUCTURES.simple;
    console.log(`   Structure: ${sections.join(' → ')}`);

    // Select drum pattern
    const drumPattern = this.getDrumPattern();

    // Generate the arrangement
    const arrangement = {
      key: this.key,
      bpm: this.bpm,
      genre: this.genre,
      sampleRate: SAMPLE_RATE,
      barDuration: this.barDuration,
      sections: [],
    };

    for (const sectionName of sections) {
      const section = this.composeSection(sectionName, progression, drumPattern);
      arrangement.sections.push(section);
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
   */
  composeSection(sectionName, progression, drumPatternName) {
    const barsPerSection = this.getSectionBars(sectionName);
    const intensity = this.getSectionIntensity(sectionName);
    const pattern = DRUM_PATTERNS[drumPatternName] || DRUM_PATTERNS.basic;

    // Generate drum tracks for this section
    const drumTracks = this.generateDrumSection(pattern, barsPerSection, intensity, sectionName);

    // Generate harmonic content
    const chordTrack = this.generateChordSection(progression, barsPerSection, intensity, sectionName);
    const bassTrack = this.generateBassSection(progression, barsPerSection, intensity, sectionName);

    // Generate melodic content for choruses and drops
    let melodyTrack = null;
    if (['chorus', 'drop', 'bridge'].includes(sectionName)) {
      melodyTrack = this.generateMelodySection(progression, barsPerSection, intensity);
    }

    // Generate arp for buildups and some verses
    let arpTrack = null;
    if (['buildup', 'verse'].includes(sectionName) && Math.random() > 0.3) {
      arpTrack = this.generateArpSection(progression, barsPerSection, intensity);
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
      arp: arpTrack,
    };
  }

  /**
   * Generate drum audio for a section.
   * Uses humanization engine for velocity variation, swing, and ghost notes.
   */
  generateDrumSection(pattern, bars, intensity, sectionName) {
    const totalSteps = bars * 16;
    const stepSamples = durationToSamples(this.stepDuration);
    const totalSamples = totalSteps * stepSamples;

    const tracks = {};

    // Skip drums for intro/breakdown at low intensity
    if (sectionName === 'intro' && intensity < 0.3) {
      return tracks;
    }

    // Generate each drum element
    for (const [element, steps] of Object.entries(pattern)) {
      const buffer = new Float32Array(totalSamples);

      // Use catalog sample if resolved, otherwise synthesize
      let hitSound;
      if (this._resolvedSamples[element]) {
        hitSound = normalizeSample(this._resolvedSamples[element].audio, 0.9);
      } else {
        switch (element) {
          case 'kick':  hitSound = generateKick(); break;
          case 'snare': hitSound = generateSnare(); break;
          case 'clap':  hitSound = generateClap(); break;
          case 'hihat': hitSound = generateHiHat({ open: false }); break;
          default: continue;
        }
      }

      if (this.humanize) {
        // Humanized path: apply swing, velocity variation, ghost notes, micro-timing
        for (let bar = 0; bar < bars; bar++) {
          const barPattern = steps.slice(0, 16); // Get one bar pattern
          const events = humanizePattern(barPattern, stepSamples, this.genre);

          for (const event of events) {
            const globalOffset = bar * 16 * stepSamples + event.offset;
            if (globalOffset >= 0 && globalOffset < totalSamples) {
              const gain = event.velocity * intensity;
              WavWriter.overlay(buffer, hitSound, Math.floor(globalOffset), gain);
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
  generateChordSection(progression, bars, intensity, sectionName) {
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    // Skip chords for some sections
    if (sectionName === 'breakdown' && intensity < 0.3) return null;

    const resolved = this._resolvedSamples['pad'];

    if (resolved) {
      // Use catalog pad sample, pitch-shifted per chord
      const baseSample = resolved.audio;
      const baseKey = resolved.sample.key;

      for (let bar = 0; bar < bars; bar++) {
        const chordIdx = bar % progression.length;
        const chord = progression[chordIdx];

        let audio = baseKey ? transposeSample(baseSample, baseKey, chord.root) : baseSample;
        audio = fitToLength(audio, barSamples);
        audio = normalizeSample(audio, 0.3 * intensity);
        WavWriter.overlay(buffer, audio, bar * barSamples, 1.0);
      }
    } else {
      // Synthesis fallback
      const chordDuration = this.barDuration;

      for (let bar = 0; bar < bars; bar++) {
        const chordIdx = bar % progression.length;
        const chord = progression[chordIdx];

        const padAudio = generatePad(chord.notes, {
          duration: chordDuration,
          gain: 0.3 * intensity,
          attack: sectionName === 'intro' ? 0.5 : 0.2,
          release: 0.3,
          filterCutoff: 1500 + 2000 * intensity,
        });

        WavWriter.overlay(buffer, padAudio, bar * barSamples, 1.0);
      }
    }

    return buffer;
  }

  /**
   * Generate bass line audio for a section.
   */
  generateBassSection(progression, bars, intensity, sectionName) {
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    if (sectionName === 'intro' && intensity < 0.5) return null;

    const beatSamples = durationToSamples(this.beatDuration);
    const resolved = this._resolvedSamples['bass'];

    if (resolved) {
      // Use catalog sample, pitch-shifted per chord root
      const baseSample = resolved.audio;
      const baseKey = resolved.sample.key;
      const noteDurationSamples = durationToSamples(this.beatDuration * 0.9);

      for (let bar = 0; bar < bars; bar++) {
        const chordIdx = bar % progression.length;
        const chord = progression[chordIdx];
        const pattern = [1, 0, 0.7, 0];

        for (let beat = 0; beat < 4; beat++) {
          if (pattern[beat] > 0) {
            let audio = baseKey ? transposeSample(baseSample, baseKey, chord.root) : baseSample;
            audio = fitToLength(audio, noteDurationSamples);
            audio = normalizeSample(audio, 0.6 * intensity * pattern[beat]);
            const offset = bar * barSamples + beat * beatSamples;
            WavWriter.overlay(buffer, audio, offset, 1.0);
          }
        }
      }
    } else {
      // Synthesis fallback
      const bassType = this.genre === 'edm' ? 'reese' :
                       this.genre === 'lofi' ? 'sub' :
                       this.genre === 'rock' ? 'pluck' : 'sub';

      for (let bar = 0; bar < bars; bar++) {
        const chordIdx = bar % progression.length;
        const chord = progression[chordIdx];
        const bassNote = `${chord.root}2`;
        const pattern = [1, 0, 0.7, 0];

        for (let beat = 0; beat < 4; beat++) {
          if (pattern[beat] > 0) {
            const bassAudio = generateBass(bassNote, {
              duration: this.beatDuration * 0.9,
              type: bassType,
              gain: 0.6 * intensity * pattern[beat],
            });
            const offset = bar * barSamples + beat * beatSamples;
            WavWriter.overlay(buffer, bassAudio, offset, 1.0);
          }
        }
      }
    }

    return buffer;
  }

  /**
   * Generate a melody line for chorus/drop sections.
   * Uses Markov chain melody generation with chord awareness when enabled.
   */
  generateMelodySection(progression, bars, intensity) {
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
      return buffer;
    }

    if (this.useMarkov && this.markov) {
      // Markov chain melody: generates musically coherent phrases
      const rhythmStyle = this.genre === 'lofi' ? 'legato' :
                          this.genre === 'edm' ? 'staccato' :
                          this.genre === 'hiphop' ? 'syncopated' : 'flowing';

      const contour = pick(['arch', 'wave', 'ascending', 'flat']);
      const stepsPerChord = Math.floor(16 * bars / progression.length);
      const melody = this.markov.generateMelody(bars, {
        rhythmStyle,
        contour,
        useMotifs: true,
        chords: progression,
        stepsPerChord,
      });

      for (const event of melody) {
        if (!event.note) continue; // Rest or tie

        const velocity = this.humanize
          ? humanizeVelocity(event.velocity, event.stepIndex, { variation: 0.15 })
          : event.velocity;

        // Apply swing timing if humanization is on
        let timingOffset = 0;
        if (this.humanize) {
          timingOffset = applySwing(event.stepIndex, stepSamples, this.genre === 'lofi' ? 0.15 : 0.05);
        }

        const noteAudio = generateSynth(event.note, {
          duration: this.stepDuration * 2, // 8th note duration
          waveform: this.genre === 'edm' ? 'sawtooth' : 'triangle',
          gain: 0.3 * intensity * velocity,
          attack: 0.01,
          decay: 0.1,
          sustain: 0.5,
          release: 0.1,
          filterCutoff: 3000 + 2000 * intensity,
        });

        const offset = event.stepIndex * stepSamples + timingOffset;
        if (offset >= 0 && offset < totalSamples) {
          WavWriter.overlay(buffer, noteAudio, Math.floor(offset), 1.0);
        }
      }
    } else {
      // Fallback: original simple melody generation
      const scale = getScale(this.key, 'pentatonicMajor');
      const eighthSamples = durationToSamples(this.beatDuration / 2);
      let prevNoteIdx = Math.floor(scale.length / 2);

      for (let bar = 0; bar < bars; bar++) {
        for (let eighth = 0; eighth < 8; eighth++) {
          if (Math.random() > 0.3) {
            const step = pick([-2, -1, -1, 0, 1, 1, 2]);
            prevNoteIdx = Math.max(0, Math.min(scale.length - 1, prevNoteIdx + step));
            const noteName = `${scale[prevNoteIdx]}5`;

            const noteAudio = generateSynth(noteName, {
              duration: this.beatDuration * 0.4,
              waveform: 'triangle',
              gain: 0.3 * intensity,
              attack: 0.01,
              decay: 0.1,
              sustain: 0.5,
              release: 0.1,
              filterCutoff: 3000 + 2000 * intensity,
            });

            const offset = bar * barSamples + eighth * eighthSamples;
            WavWriter.overlay(buffer, noteAudio, offset, 1.0);
          }
        }
      }
    }

    return buffer;
  }

  /**
   * Generate an arpeggio section.
   */
  generateArpSection(progression, bars, intensity) {
    const barSamples = durationToSamples(this.barDuration);
    const totalSamples = bars * barSamples;
    const buffer = new Float32Array(totalSamples);

    for (let bar = 0; bar < bars; bar++) {
      const chordIdx = bar % progression.length;
      const chord = progression[chordIdx];

      // Create arp notes in higher octave
      const arpNotes = chord.notes.map(n => {
        const match = n.match(/^([A-G][#b]?)(\d)$/);
        return `${match[1]}${parseInt(match[2]) + 2}`; // 2 octaves up from chord
      });

      const arpAudio = generateArp(arpNotes, {
        bpm: this.bpm,
        noteValue: '1/16',
        duration: this.barDuration,
        pattern: pick(['up', 'updown', 'random']),
        waveform: 'square',
        gain: 0.2 * intensity,
        filterCutoff: 2000 + 3000 * intensity,
      });

      WavWriter.overlay(buffer, arpAudio, bar * barSamples, 1.0);
    }

    return buffer;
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
