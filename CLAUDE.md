# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AI Music Engine is a zero-dependency Node.js (18+) application that generates music through pure mathematical audio synthesis. It produces WAV audio files, stem exports, and DAW project files (Reaper .rpp, Ableton .als) — all without any npm dependencies.

## Commands

```bash
npm run generate    # Generate synthetic sample library to samples/
npm run compose     # Compose a song from the sample catalog
npm run catalog     # Display catalog summary
npm run demo        # Full pipeline: generate + compose multiple genres
npm run ui          # Start web UI on http://localhost:3000
npm run import      # Import samples from Google Drive (default path)
npm run import:logic # Import Logic Pro Quicksampler samples
npm run stem-import # Import and slice stems (requires directory arg)
npm run demo:showcase # Generate 6 genre showcase compositions to showcase/
npm run pack-create # Create pack-catalog.json from WAV directory
npm run lint        # ESLint on src/ and test/
npm run lint:fix    # ESLint with auto-fix
npm test            # Run all tests (node:test runner)
npm run test:watch  # Run tests in watch mode
npm run test:e2e    # Run Playwright E2E tests against web UI
```

Custom import path: `node src/index.js import /path/to/samples`
Stem import: `node src/index.js stem-import /path/to/stems`
Pack create: `node src/index.js pack-create /path/to/wavs`

## Architecture

The system is a **pipeline architecture** with a clean dependency DAG (no circular imports):

```
CLI (index.js) — command router, orchestrates full pipeline
  ↓
Generator (generator.js) — pure-math audio synthesis (oscillators, envelopes, filters, drums, bass, dual-osc synths, pads + velocity→timbre, attack noise, amplitude breathing)
  ↓
Catalog (catalog.js) — indexes samples with metadata (key, BPM, type, tags), persists as catalog.json
  ↓
Composer (composer.js) — arranges full songs: song structures, drum patterns, chord progressions, melody, arps
  │   uses: Arranger (composition/arranger.js) — energy curves, track activation, drum variation, transitions
  │   uses: MotifMelody (composition/motif-melody.js) — motif-based melody with phrase templates, climax, breathing
  │   uses: EmotionalChords (composition/emotional-chords.js) — per-section progressions, borrowed chords, harmonic rhythm
  │   uses: MarkovMelody (composition/markov-melody.js) — Markov chain melody generation with style matrices (fallback)
  │   uses: Humanize (composition/humanize.js) — velocity/swing/timing/ghost notes per genre preset
  ↓
Mixer (mixer.js) — stereo rendering with per-track gain/pan, genre-aware effects, brick-wall limiter; exports WAV + stems
  │   uses: GenrePresets (genre-presets.js) — per-track effect maps for 9 genres (lofi, edm, hiphop, pop, trap, rock, house, dnb, jazz)
  ↓
Exporters (exporters/reaper-project.js, exporters/ableton-project.js) — DAW project files referencing stems
```

**Audio I/O** (foundational, no internal dependencies):
- `utils/music-theory.js` — scales, chords (incl. extended: min9, maj9, dom9, add9, min11, maj13), progressions, note/frequency conversion, `normalizeNoteName()`
- `utils/wav-writer.js` — 16-bit PCM WAV encoder, mix/concat/overlay utilities
- `utils/wav-reader.js` — WAV decoder (16/24-bit PCM, 32-bit float) → mono Float32Array
- `utils/aiff-reader.js` — AIFF/AIFF-C decoder (Logic Pro .aif) → mono Float32Array

**Audio Analysis** (`analysis/` — pure JS, zero dependencies):
- `analysis/fft.js` — Radix-2 Cooley-Tukey FFT, Hann/Hamming windows
- `analysis/key-detector.js` — STFT → chromagram → Krumhansl-Schmuckler key detection
- `analysis/bpm-detector.js` — Spectral flux onset detection → autocorrelation BPM detection
- `analysis/audio-features.js` — RMS, peak, crest factor, ZCR, spectral centroid, one-shot/loop classification
- `analysis/audio-analyzer.js` — Orchestrator: runs appropriate analyses per sample type

**Import Pipeline** (`import/`):
- `import/filename-parser.js` — Extract BPM, key, type, tags from filenames and directory structure
- `import/bulk-importer.js` — Recursive directory scanner, ZIP extraction, incremental import, progress reporting

**Stem Engine** (`stem-engine/` — slices song stems into reusable samples):
- `stem-engine/slicer.js` — Spectral flux onset detection → audio slicing with fade-in/out
- `stem-engine/classifier.js` — Decision-tree instrument classification from audio features
- `stem-engine/pattern-learner.js` — Arrangement analysis: section detection, instrument co-occurrence
- `stem-engine/stem-importer.js` — Orchestrator: scan → decode → slice → classify → catalog

**DSP Effects** (`effects.js`):
- `plateReverb`/`monoReverb` — Dattorro plate reverb
- `stereoDelay` — Ping-pong delay with feedback
- `compressor` — Feed-forward RMS compressor
- `eq3Band` — 3-band EQ (low/mid/high)
- `saturation` — Tanh waveshaping
- `chorus` — Modulated delay with LFO
- `bitcrusher` — Bit depth and sample rate reduction
- `sidechainCompress` — Envelope follower ducking
- `brickwallLimiter` — Lookahead brick-wall limiter (ceiling enforcement)

**Sample Similarity** (`analysis/sample-similarity.js`):
- Feature vector extraction (26 dimensions: MFCCs, spectral, amplitude, envelope, BPM, key)
- Similarity scoring (weighted Euclidean distance)
- Compatibility scoring (for mixing: MFCC closeness, spectral complementarity, key/BPM proximity)
- `findSimilar`/`findCompatible` — ranked search across catalog

**Kit Management** (`kits.js`):
- Load/save/delete kits as JSON files in `kits/` directory
- `autoGenerateKit` — compatibility-scored sample selection across track roles (kick, snare, hihat, clap, bass, pad, synth)

**AI Bridge** (`ai-bridge.js`):
- Proxy to local AI sample generation server (localhost:8000)
- `checkAiServer`, `generateAiSample`, `generateAndCatalog`

**Web layer** (`web/server.js` + `web/public/index.html`):
- Zero-dependency HTTP server with REST API (`/api/catalog`, `/api/compose`, `/api/output`, `/api/audio/:file`, `/api/stem-import`, `/api/arrangements`, `/api/kits`, `/api/remix`, `/api/ai-status`, `/api/ai-generate`, `/api/genre-presets`, `/api/output/:id` DELETE/PATCH)
- Single-file browser UI with Compose, Samples, and Stems tabs (waveform visualization, playback, stem controls, kit management, effects grid, AI sample generator panel)

## Key Conventions

- **ES Modules** throughout (`"type": "module"` in package.json, use `import`/`export`)
- **No runtime dependencies** — all audio synthesis, WAV encoding, HTTP serving, and gzip (for .als) use Node.js built-ins only. ESLint is a devDependency only
- **Sample rate**: 44100 Hz (constant in generator.js)
- **Audio data**: Float32Array buffers throughout the pipeline, converted to 16-bit PCM only at WAV export
- **Output directories**: `samples/` for generated sample library, `output/` for compositions (both gitignored)

## Testing

- **403 total tests**: 372 unit/integration + 31 Playwright E2E
- **Integration tests** (`test/*.test.js`): `node:test` + `assert/strict`, no mock libraries
  - `effects.test.js` — saturation, chorus, bitcrusher, sidechain (18 tests)
  - `ai-bridge.test.js` — server availability check (3 tests)
  - `sample-similarity.test.js` — feature vectors, similarity, compatibility (18 tests)
  - `kits.test.js` — load/save/delete/auto-generate kits (14 tests)
  - `mixer-effects.test.js` — per-track effects pipeline, WAV/stem export (14 tests)
  - `server-api.test.js` — HTTP API endpoints on port 3456 (14 tests)
  - `synth-quality.test.js` — arp unison/SVF/saturation, synth saturation/vibrato, SYNTH_PRESETS (15 tests)
- **E2E tests** (`test/e2e/ui.test.js`): Playwright, 31 browser tests
- **Fixture pattern**: temp dirs in `test/.fixtures/<name>/` cleaned up with `before()/after()`

## Samples Path

User's sample library is located at: `/Users/brian/bcrumrin@gmail.com - Google Drive/My Drive/Music/Samples`
