# Vibeverse

Zero-dependency Node.js engine for AI-powered music composition, sample generation, and DAW project export.

## Architecture

```
src/
├── library.js                  # Side-effect free package entrypoint
├── index.js                    # CLI entry point and command router
├── composer.js                 # Song arrangement engine (structure, drums, harmony, melody)
├── mixer.js                    # Stereo rendering, per-track gain/pan, master bus processing
├── generator.js                # Audio synthesis (kick, snare, hihat, clap, bass, synth, pad, arp)
├── catalog.js                  # Sample library indexing and metadata
├── composition/
│   ├── markov-melody.js        # Markov chain melody generator with style matrices
│   └── humanize.js             # Velocity variation, swing, micro-timing, ghost notes
├── exporters/
│   ├── reaper-project.js       # .rpp file generator
│   └── ableton-project.js      # .als (gzipped XML) file generator
├── utils/
│   ├── music-theory.js         # Scales, chords, progressions, note/freq conversion
│   └── wav-writer.js           # PCM WAV encoder, buffer overlay utility
└── web/
    ├── server.js               # Zero-dependency HTTP server + REST API
    └── public/
        └── index.html          # Single-file browser UI (HTML/CSS/JS)
```

## Setup

```bash
node --version  # Requires Node.js 18+
# No npm install needed - zero external dependencies
```

## Library Usage

```js
import { Composer, Mixer, SampleCatalog } from 'vibeverse';

const catalog = new SampleCatalog('./samples');
await catalog.load();

const composer = new Composer({
  key: 'C',
  bpm: 110,
  genre: 'lofi',
  structure: 'simple',
  catalog,
});

await composer.resolveSamples();
const arrangement = composer.compose();

const mixer = new Mixer({ sampleRate: arrangement.sampleRate, genre: arrangement.genre });
const audio = mixer.render(arrangement);
await mixer.exportWav(audio, './output/track.wav');
```

The package root is side-effect free. CLI behavior only runs when `src/index.js` is executed directly.

## CLI Commands

```bash
node src/index.js generate              # Generate sample library (synth drums, bass, pads)
node src/index.js compose [key] [bpm] [genre]  # Compose a song
node src/index.js catalog               # Show catalog summary
node src/index.js demo                  # Full pipeline demo
node src/index.js demo:showcase         # Generate 6 genre showcase compositions
node src/index.js ui [port]             # Start web UI (default port 3000)
node src/index.js pack-create <dir>     # Create pack-catalog.json from WAV directory
```

Or via npm scripts:

```bash
npm run generate
npm run compose
npm run catalog
npm run demo
npm run demo:showcase
npm run ui
npm run pack-create
```

### Compose examples

```bash
node src/index.js compose C 120 lofi
node src/index.js compose G 128 edm
node src/index.js compose A 90 hiphop
```

## Output

Every `compose` run produces:

```
output/
├── {genre}_{key}_{bpm}bpm_{timestamp}.wav      # Full stereo mix
├── {genre}_{key}_{bpm}bpm_{timestamp}.rpp      # Reaper project (open directly)
├── {genre}_{key}_{bpm}bpm_{timestamp}.als      # Ableton project (open directly)
└── {genre}_{key}_{bpm}bpm_{timestamp}_stems/
    ├── kick.wav
    ├── snare.wav
    ├── hihat.wav
    ├── clap.wav      # (genre-dependent)
    ├── bass.wav
    ├── chords.wav
    ├── melody.wav
    └── arp.wav        # (section-dependent)
```

DAW projects are pre-routed: each stem gets its own track with volume, pan, and color coding already set.

## Key Classes and APIs

### `Composer` (src/composer.js)

Main composition engine. Generates a complete arrangement object.

```js
import { Composer } from './composer.js';

const composer = new Composer({
  key: 'C',              // Root key (any of: C C# D D# E F F# G G# A A# B)
  bpm: 120,              // Tempo
  genre: 'lofi',         // pop | rock | edm | lofi | hiphop | trap | house | dnb
  structure: 'simple',   // simple | standard | edm | lofi | minimal
  humanize: true,        // Enable velocity/timing humanization (default: true)
  useMarkov: true,       // Enable Markov chain melodies (default: true)
});

const arrangement = composer.compose();
// Returns: { key, bpm, genre, sampleRate, barDuration, sections[], totalDuration, totalSamples }
```

**Song structures:**
- `simple`: intro - verse - chorus - verse - chorus - outro
- `standard`: intro - verse - chorus - verse - chorus - bridge - chorus - outro
- `edm`: intro - buildup - drop - breakdown - buildup - drop - outro
- `lofi`: intro - verse - verse - chorus - verse - outro
- `minimal`: intro - verse - chorus - outro

**Section bar counts:** intro=4, verse=8, chorus=8, bridge=4, buildup=4, drop=8, breakdown=4, outro=4

**Section intensity** (0.0-1.0): controls volume, filter cutoff, and note density per section. drop=1.0, chorus=0.9, buildup=0.7, verse=0.6, bridge=0.5, outro=0.4, intro/breakdown=0.3.

### `Mixer` (src/mixer.js)

Renders arrangements to stereo audio and exports WAV/stems.

```js
import { Mixer } from './mixer.js';

const mixer = new Mixer({ sampleRate: 44100 });
const audio = mixer.render(arrangement);        // { left: Float32Array, right: Float32Array }
await mixer.exportWav(audio, 'output/mix.wav');
await mixer.exportStems(arrangement, 'output/stems/');
```

**Default mix levels:**

| Track  | Gain | Pan   |
|--------|------|-------|
| kick   | 0.85 | 0.0   |
| snare  | 0.75 | 0.0   |
| clap   | 0.65 | 0.0   |
| hihat  | 0.45 | +0.2  |
| bass   | 0.80 | 0.0   |
| chords | 0.40 | -0.1  |
| melody | 0.50 | +0.15 |
| arp    | 0.35 | -0.2  |

Master bus applies normalization + tanh soft clipping at 0.85 gain.

### `MarkovMelody` (src/composition/markov-melody.js)

Generates melodies using first-order Markov chains over scale degrees.

```js
import { MarkovMelody } from './composition/markov-melody.js';

const markov = new MarkovMelody({
  key: 'C',
  scale: 'pentatonicMinor',    // major | minor | harmonicMinor | dorian | pentatonicMajor | pentatonicMinor | blues
  style: 'lofi',               // pop | lofi | edm | hiphop (selects transition matrix)
  octave: 5,                   // Base octave
  range: 10,                   // Scale degrees to span
});

// Low-level: get pitch sequence as scale degree indices
const pitchSeq = markov.generatePitchSequence(64, {
  contour: 'arch',        // arch | ascending | descending | wave | flat
  resolveToRoot: true,
});

// Low-level: get rhythm sequence
const rhythmSeq = markov.generateRhythmSequence(64, 'flowing');
// Returns: [{ type: 'hit'|'rest'|'tie', velocity: 0-1 }, ...]

// High-level: combined melody with pitch + rhythm + motif development
const melody = markov.generateMelody(8, {  // 8 bars
  rhythmStyle: 'flowing',     // flowing | staccato | legato | syncopated
  contour: 'arch',
  useMotifs: true,             // Repeat/vary short phrases
});
// Returns: [{ note: 'C5'|null, velocity: 0-1, stepIndex: 0-127 }, ...]
```

**Style matrices** define transition probabilities between scale degree intervals. Each style has different tendencies:
- `pop`: mostly stepwise motion, occasional thirds
- `lofi`: smooth, small intervals
- `edm`: larger intervals, arpeggiated feel
- `hiphop`: pentatonic-feeling with rhythmic focus

**Motif development** extracts a 4-8 step phrase from bar 1 and repeats it with variations (exact, transposed up/down, or inverted) in later bars with 50% probability.

### Humanization (src/composition/humanize.js)

All functions are stateless and composable.

```js
import {
  humanizePattern,       // Full pipeline for a 16-step drum pattern
  humanizeVelocity,      // Single-note velocity humanization
  applySwing,            // Swing timing offset
  microTimingOffset,     // Gaussian micro-timing jitter
  tempoDrift,            // Slow BPM variation
  shouldGhostNote,       // Ghost note decision
} from './composition/humanize.js';

// Full pipeline: takes a 16-step pattern array, returns humanized events
const events = humanizePattern(
  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],  // kick pattern
  stepDurationInSamples,
  'lofi',              // genre preset
  { swing: 0.2 }       // optional overrides
);
// Returns: [{ step, offset (samples), velocity, isGhost }, ...]
```

**Genre presets** (src/composition/humanize.js `HUMANIZE_PRESETS`):

| Genre   | Swing | Vel.Var | Timing Jitter | Ghost % | Accent | Drift  |
|---------|-------|---------|---------------|---------|--------|--------|
| lofi    | 0.15  | 0.20    | 0.012         | 15%     | 0.30   | 0.005  |
| hiphop  | 0.20  | 0.25    | 0.015         | 20%     | 0.35   | 0.003  |
| edm     | 0.00  | 0.08    | 0.003         | 5%      | 0.40   | 0.000  |
| house   | 0.08  | 0.10    | 0.005         | 8%      | 0.35   | 0.001  |
| pop     | 0.05  | 0.15    | 0.008         | 10%     | 0.30   | 0.002  |
| rock    | 0.03  | 0.20    | 0.010         | 8%      | 0.40   | 0.004  |
| jazz    | 0.25  | 0.30    | 0.020         | 25%     | 0.25   | 0.008  |
| trap    | 0.10  | 0.15    | 0.006         | 12%     | 0.40   | 0.001  |

**Swing** delays every other 8th note (16th-note positions 1 and 3 within each beat). 0.0 = straight, 0.5 = full triplet.

**Accent patterns** available: `standard` (beat 1 emphasis), `backbeat` (beats 2 & 4), `offbeat`, `clave`.

### DAW Exporters

```js
import { generateReaperProject } from './exporters/reaper-project.js';
import { generateAbletonProject } from './exporters/ableton-project.js';

const opts = {
  projectPath: 'output/song.rpp',  // or .als
  stems: [{ name: 'kick', path: 'output/stems/kick.wav' }, ...],
  bpm: 120,
  sampleRate: 44100,
  duration: 80,       // seconds
  key: 'C',
  genre: 'lofi',
};

await generateReaperProject(opts);   // Plain-text .rpp
await generateAbletonProject(opts);  // Gzipped XML .als
```

Both generators:
- Create one track per stem
- Set volume/pan per instrument type
- Color-code tracks (drums=warm, bass=blue, melody=green, arp=purple)
- Reference stem WAVs via relative paths
- Set project tempo and time signature
- Add metadata notes (key, BPM, genre, generation date)

### Music Theory (src/utils/music-theory.js)

```js
import {
  noteToFreq,          // 'A4' → 440
  midiToFreq,          // 69 → 440
  noteToMidi,          // 'C4' → 60
  getScale,            // ('C', 'minor') → ['C', 'D', 'D#', 'F', 'G', 'G#', 'A#']
  getChord,            // ('C', 'major', 4) → ['C4', 'E4', 'G4']
  getProgression,      // ('C', 'pop') → [{root, type, notes}, ...]
  pitchShiftRatio,     // ('C', 'G') → 1.498
  noteDuration,        // (120, '1/8') → 0.25 (seconds)
  durationToSamples,   // (0.25) → 11025
  pick,                // Random array element
} from './utils/music-theory.js';
```

**Available scales:** major, minor, harmonicMinor, melodicMinor, dorian, mixolydian, pentatonicMajor, pentatonicMinor, blues

**Available progressions:** pop (I-V-vi-IV), blues (I7-IV7-I7-V7), jazz (ii-V-I), rock (I-IV-V-I), emotional (vi-IV-I-V), dark (i-VI-III-VII), lofi (ii7-V7-Imaj7-vi7), edm (i-VI-VII-iv)

**Available chord types:** major, minor, dim, aug, dom7, major7, minor7, sus2, sus4

### Audio Generator (src/generator.js)

All generators return `Float32Array` audio buffers at 44100 Hz.

```js
generateKick(opts?)       // Sine sweep with pitch envelope
generateSnare(opts?)      // Noise burst + sine body
generateHiHat(opts?)      // { open: bool } - filtered noise
generateClap(opts?)       // Layered noise bursts
generateBass(note, opts?) // { type: 'sub'|'reese'|'pluck'|'acid', duration, gain }
generateSynth(note, opts?) // { waveform, duration, gain, attack, decay, sustain, release, filterCutoff }
generatePad(notes[], opts?) // Multi-note pad with { duration, gain, attack, release, filterCutoff }
generateArp(notes[], opts?) // { bpm, noteValue, duration, pattern: 'up'|'updown'|'random', waveform }
pitchShift(buffer, ratio)  // Resample-based pitch shifting
```

### Web UI Server (src/web/server.js)

```bash
npm run ui        # http://localhost:3000
npm run ui 8080   # custom port
```

**REST API:**

| Method | Path              | Description                    |
|--------|-------------------|--------------------------------|
| GET    | /                 | Serve browser UI               |
| GET    | /api/catalog      | Sample library metadata        |
| GET    | /api/output       | List generated compositions    |
| POST   | /api/compose      | Generate new composition       |
| GET    | /api/audio/:file  | Stream audio file              |
| GET    | /api/download/:f  | Download DAW project file      |

**POST /api/compose** body:
```json
{
  "genre": "lofi",
  "key": "C",
  "bpm": 120,
  "structure": "simple",
  "humanize": true,
  "useMarkov": true
}
```

Returns composition metadata with URLs for audio, stems, .rpp, and .als files.

## .gitignore

Generated files are gitignored:
```
samples/*/
samples/catalog.json
output/
node_modules/
```

Run `npm run generate` after cloning to rebuild the sample library, then `npm run compose` to create compositions.

## Audio Examples

Generate a showcase of 6 genre compositions with full genre-aware effects:

```bash
npm run demo:showcase
```

This produces `showcase/` with WAV mixes, stems, and DAW project files (.rpp, .als) for lofi, edm, hiphop, pop, trap, and jazz.

## Genre-Aware Effects

Each genre applies per-track effect presets automatically. The mixer merges genre defaults with any user overrides.

| Genre  | Highlights |
|--------|------------|
| lofi   | Bitcrushed hihats/melody, chorus on chords, saturated bass/snare |
| edm    | Compressed kick/bass, sidechain on bass/chords/pad/arp, delay on melody/arp |
| hiphop | Heavy low-end EQ, compressed kick/snare, saturated bass |
| pop    | Chorus on chords, balanced reverb/delay on melody, compressed bass |
| trap   | Compressed kick, saturated bass with sidechain, bitcrushed arp |
| rock   | Saturation on bass/chords/melody, compressed drums |
| house  | Sidechain on bass/chords/pad/arp, compressed kick/bass |
| dnb    | Heavy sidechain, saturated bass, compressed drums |
| jazz   | Chorus on chords/pad, generous reverb, natural EQ |

## Contributing Sample Packs

Create a `pack-catalog.json` for any directory of WAV files:

```bash
npm run pack-create -- /path/to/samples
```

### Directory Structure

```
my-sample-pack/
├── kicks/
│   ├── kick_punchy.wav
│   └── kick_deep.wav
├── snares/
│   └── snare_crack.wav
├── bass/
│   └── bass_sub_C.wav
└── synths/
    └── synth_saw_A.wav
```

### Naming Conventions

Include metadata in filenames for automatic detection:
- **Key**: `bass_sub_C.wav`, `pad_Am.wav`
- **BPM**: `loop_120bpm.wav`, `beat_140.wav`
- **Type**: Directory name or prefix (`kicks/`, `kick_`, `snare_`, `bass_`, `synth_`, `pad_`)
- **Tags**: Additional words become tags (`kick_punchy_tight.wav` → tags: punchy, tight)
