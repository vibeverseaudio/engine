# Passion Engine — Implementation Review

## Status: All 4 Phases Implemented, Bug Fixes Applied

Four modules (`arranger.js`, `motif-melody.js`, `emotional-chords.js`, generator.js enhancements) are in place and wired into `composer.js`. Extended chord types are in `music-theory.js`. 295 tests passing across 4 test files covering the new modules.

---

## Part 1: Edits & Bug Fixes

### 1.1 — `arranger.js`: ramp-up and ramp-down use identical code — FIXED

Ramp-down now uses a concave ease-out curve `(1 - Math.pow(1 - progress, 3))` for fast decay early and slow taper at end, distinct from the ramp-up easeInOut curve.

### 1.2 — `arranger.js`: genre sharpness math inverted — FIXED

Changed from `Math.pow(energy, 1/sharpness)` to `Math.pow(energy, sharpness)`. EDM/trap/dnb energy curves now have sharper contrast as intended (0.3^1.5 ≈ 0.16 instead of 0.3^0.667 ≈ 0.45).

### 1.3 — `motif-melody.js`: melody not starting on chord tones — FIXED

`generateMotifMelody()` now snaps the starting scale degree to the nearest chord tone (within ±2 degrees of the register center). The seed motif's relative interval system is unchanged, but the melody now begins on harmonically grounded pitches.

### 1.4 — `motif-melody.js`: climax approach direction — NOT A BUG

The original review claimed approach notes could go down instead of up. Verified: `peakIdx` is set to `currentIdx + 4` (clamped to `scaleNotes.length - 1`), so approach indices `peakIdx - 1, peakIdx - 2, peakIdx - 3` are always below the peak, forming an ascending approach. The bounds check `approachIdx >= 0` prevents negative indices. No fix needed.

### 1.5 — `emotional-chords.js`: `realizeProgression` always uses major scale — FIXED

`realizeProgression()` now accepts a `mode` parameter (default `'major'`). Progressions tagged `mode: 'minor'` (moody-minor, power-drop) derive chord roots from the natural minor scale, giving correct notes (e.g., degree 6 in C minor = Ab, not A).

### 1.6 — `emotional-chords.js`: borrowed chord degree typing too simple — FIXED

Replaced the hardcoded `degree === 4 ? 'minor' : 'major'` with full diatonic quality lookup tables for both natural minor (i, ii°, III, iv, v, VI, VII) and major (I, ii, iii, IV, V, vi, vii°) modes.

### 1.7 — `composer.js`: transition audio silently dropped — NOT A BUG

The mixer reads `section.drums._transition` at lines 157-164, overlaying the transition audio onto the snare track with the correct time offset. Transitions are rendered.

### 1.8 — `composer.js`: chord activation check too broad — FIXED

Changed from `.some()` (any single bar) to a count-based threshold requiring ≥40% of bars in the section to have the track active. Applied to chords, bass, melody, and arp activation checks. Prevents a single high-energy bar from enabling a track for the entire section.

---

## Part 2: Omissions (Remaining)

### 2.1 — Counter-Melody (variation.addCounterMelody)

`getSectionVariation` sets `addCounterMelody: true` for verse 3+, but `composeSection` never generates a counter-melody track. This flag is defined but not consumed.

**Implementation sketch:** Generate a second melody with the motif inverted or fragmented, pitched in a complementary register, rendered to a separate buffer at ~60% of melody gain, panned opposite.

### 2.2 — Stereo Width Variation (variation.widenStereo)

`getSectionVariation` sets `widenStereo: true` for later choruses, but no code in composer or mixer reads this flag to widen the stereo image.

**Implementation:** The mixer could apply a Haas delay (1-15ms offset between L/R channels) or mid/side processing when `widenStereo` is set on a section. This would require passing variation data through to the mixer.

### 2.3 — Silence-Gap Transition Handling

`generateTransition` returns `{ type: 'silence-gap', silenceDuration, ... }` for buildup→drop, but the composer only checks for `transition.audio`. The silence gap is never applied — the last beat of the buildup isn't muted.

### 2.4 — Motif Persistence Across Sections

The seed motif is regenerated for every section. A real song uses the *same* motif developed differently in verse vs chorus. The chorus motif should be a transformed version of the verse motif.

**Implementation:** Generate the seed motif once in `compose()`, pass it to all `generateMotifMelody` calls, let the section template determine how it's developed.

### 2.5 — Harmonic Rhythm Acceleration

The `accelerating` harmonic rhythm type exists in `emotional-chords.js` but would sound jarring if the bass and melody aren't also aware of the faster chord changes. Currently the bass uses its own chord schedule and melody ignores chord boundaries entirely.

---

## Part 3: Mixing & Effects Strategy

### Current State

The mixer applies effects *uniformly* — same reverb, delay, EQ for the entire song. This is one of the biggest remaining gaps. A real mix changes throughout the song:

- **Intro**: Heavy reverb, minimal compression, lots of space
- **Verse**: Moderate reverb, focused midrange, pulled-back drums
- **Chorus**: Tight compression, wider stereo, more high-end
- **Drop**: Maximum compression, sidechain pumping, minimal reverb
- **Breakdown**: Heavy reverb, stripped drums, wide pad
- **Outro**: Gradually increasing reverb decay, fading compression

### Proposed: Section-Aware Mix Engine

The arrangement already has per-section energy data. The mixer should read it.

#### 3.1 — Pass Energy Curve to Mixer

```js
// In composer.js compose(), add to arrangement:
arrangement.energyCurve = energyCurve;
arrangement.trackActivation = trackActivation;
arrangement.sectionVariations = variationMap; // map section index → variation
```

#### 3.2 — Dynamic Send Levels

Instead of fixed reverb/delay sends per track, modulate them by section energy:

```js
function getSendLevels(trackName, sectionEnergy, sectionName) {
  const base = TRACK_SENDS[trackName] || {};
  const energy = sectionEnergy.energy;

  // Lower energy → more reverb (more space), higher energy → less (tighter)
  const reverbMod = sectionName === 'breakdown' ? 1.5 :
                    sectionName === 'drop' ? 0.3 :
                    1.0 - energy * 0.5;

  // Higher energy → more delay (rhythmic interest)
  const delayMod = energy > 0.7 ? 1.3 : 1.0;

  return {
    reverb: (base.reverb || 0) * reverbMod,
    delay: (base.delay || 0) * delayMod,
    eq: base.eq,
  };
}
```

#### 3.3 — Section-Aware Master Bus

The master bus EQ/compression should change per section:

| Section    | Compression | Low EQ | High EQ | Stereo Width |
|-----------|-------------|--------|---------|-------------|
| intro     | light       | -1     | -1      | narrow      |
| verse     | moderate    | 0      | 0       | normal      |
| chorus    | heavy       | +1     | +2      | wide        |
| drop      | maximum     | +3     | +1      | wide        |
| breakdown | light       | -2     | -1      | very wide   |
| outro     | light→none  | -1     | -2      | narrowing   |

#### 3.4 — Sidechain Ducking Should Be Section-Aware

Currently EDM sidechain is always on. It should only pump during drops and choruses, not during breakdowns and intros where it kills the vibe.

#### 3.5 — Per-Track Activation Gain in the Mixer

Right now the composer applies activation gain during audio generation (e.g., drum velocity scaling). This means the gain fades are baked into the audio. It would be cleaner to pass raw audio to the mixer and let the mixer apply activation gains. This would allow:
- Smoother crossfades (the mixer has access to the full stereo field)
- Effects that ramp in/out with the track (reverb tail extending beyond the last note)
- Visual stem exports that show the pre-fade levels

---

## Part 4: Song Evaluation System

### What to Check

A generated song should be evaluated on multiple axes. Some are verifiable algorithmically, others need listening tests.

#### 4.1 — Structural Correctness (Automated)

```js
function evaluateStructure(arrangement) {
  const checks = [];

  // 1. Energy curve monotonicity within sections
  for (const section of arrangement.sections) {
    // Chorus/drop energy should never go below 0.6
    if (['chorus', 'drop'].includes(section.name) && section.intensity < 0.6) {
      checks.push({ level: 'warn', msg: `${section.name} intensity too low: ${section.intensity}` });
    }
  }

  // 2. Duration sanity
  if (arrangement.totalDuration < 30) checks.push({ level: 'error', msg: 'Song too short (<30s)' });
  if (arrangement.totalDuration > 300) checks.push({ level: 'warn', msg: 'Song very long (>5min)' });

  // 3. Section contrast: chorus should be higher energy than verse
  const verses = arrangement.sections.filter(s => s.name === 'verse');
  const choruses = arrangement.sections.filter(s => s.name === 'chorus');
  if (verses.length && choruses.length) {
    const avgVerse = verses.reduce((s, v) => s + v.intensity, 0) / verses.length;
    const avgChorus = choruses.reduce((s, c) => s + c.intensity, 0) / choruses.length;
    if (avgChorus <= avgVerse) {
      checks.push({ level: 'warn', msg: 'Chorus not louder than verse — weak contrast' });
    }
  }

  return checks;
}
```

#### 4.2 — Harmonic Correctness (Automated)

```js
function evaluateHarmony(arrangement, key) {
  const checks = [];

  for (const section of arrangement.sections) {
    // Check that melody notes are in-key (or are valid passing/chromatic tones)
    // Check that bass notes match chord roots
    // Check that borrowed chords resolve properly
  }

  return checks;
}
```

Key things to verify:
- **Melody notes are in scale** (>90% of notes should be diatonic, <10% chromatic)
- **Bass follows chord roots** (every bass note should match the current chord root)
- **No parallel fifths/octaves** between melody and bass (optional, classical rule)
- **Chromatic chords resolve** (borrowed bVI should move to V or IV, not hang)

#### 4.3 — Audio Quality (Automated)

```js
function evaluateAudio(wavBuffer) {
  const checks = [];

  // 1. Clipping detection
  let clipCount = 0;
  for (let i = 0; i < wavBuffer.length; i++) {
    if (Math.abs(wavBuffer[i]) > 0.99) clipCount++;
  }
  if (clipCount > wavBuffer.length * 0.001) {
    checks.push({ level: 'error', msg: `Clipping detected: ${clipCount} samples` });
  }

  // 2. Silence detection (dead air > 2 seconds)
  let silentRun = 0;
  const silenceThreshold = 0.001;
  for (let i = 0; i < wavBuffer.length; i++) {
    if (Math.abs(wavBuffer[i]) < silenceThreshold) {
      silentRun++;
      if (silentRun > 44100 * 2) {
        checks.push({ level: 'warn', msg: `Dead air at ${(i / 44100).toFixed(1)}s` });
        silentRun = 0;
      }
    } else {
      silentRun = 0;
    }
  }

  // 3. Dynamic range (crest factor)
  // RMS vs peak — should be 6-14 dB for most music
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < wavBuffer.length; i++) {
    sumSq += wavBuffer[i] * wavBuffer[i];
    peak = Math.max(peak, Math.abs(wavBuffer[i]));
  }
  const rms = Math.sqrt(sumSq / wavBuffer.length);
  const crestFactor = 20 * Math.log10(peak / rms);
  if (crestFactor < 3) checks.push({ level: 'warn', msg: 'Over-compressed (crest < 3dB)' });
  if (crestFactor > 20) checks.push({ level: 'warn', msg: 'Too dynamic (crest > 20dB)' });

  // 4. Spectral balance (via FFT)
  // Low (<200Hz) should be 20-40% of energy
  // Mid (200-4000Hz) should be 40-60%
  // High (>4000Hz) should be 10-25%

  return checks;
}
```

#### 4.4 — Melodic Quality (Automated)

- **Motif recurrence**: The same interval pattern should appear 2+ times
- **Climax positioning**: The highest note should be in the 50-75% range of the phrase
- **Breathing**: At least 15% of melody time should be rests
- **Leap resolution**: Every leap (>=3 scale degrees) should be followed by stepwise motion
- **Register usage**: Chorus notes should average higher than verse notes

#### 4.5 — Arrangement Quality (Automated)

- **Track density curve**: Number of active tracks should correlate with energy
- **No "wall of sound" for >8 consecutive bars**: At least one track should drop out
- **Transitions present**: There should be a fill or riser before every chorus/drop
- **Section variety**: Verse 2 should differ from Verse 1 (different drum pattern, added element)

#### 4.6 — Evaluation Runner (Proposed API)

```js
// src/evaluation/song-evaluator.js
export function evaluateSong(arrangement, audioBuffer) {
  return {
    structure: evaluateStructure(arrangement),
    harmony: evaluateHarmony(arrangement, arrangement.key),
    audio: evaluateAudio(audioBuffer),
    melody: evaluateMelody(arrangement),
    arrangement: evaluateArrangement(arrangement),
    score: computeOverallScore(/* all checks */),
  };
}
```

Integrate into the CLI:
```bash
npm run compose -- --evaluate  # Compose + run evaluator, print report
```

---

## Part 5: Priority Roadmap (What to Do Next)

### Completed
1. ~~Fix ramp-down curve shape in arranger.js~~ (1.1)
2. ~~Fix genre sharpness math in arranger.js~~ (1.2)
3. ~~Melody starts on chord tones~~ (1.3)
4. ~~Fix `realizeProgression` to support minor scales~~ (1.5)
5. ~~Fix borrowed chord quality lookup~~ (1.6)
6. ~~Fix chord activation threshold (`.some()` → majority)~~ (1.8)
7. ~~Phase 4 generator enhancements~~ (velocity→timbre, attack noise, dual oscillator, portamento, amplitude breathing — all implemented in generator.js)
8. ~~Verify mixer reads `_transition` audio~~ (1.7 — confirmed working)

### Short Term (High Impact) — COMPLETED
9. ~~Motif persistence across sections~~ (seed motif generated once, developed per section)
10. ~~Section-aware mix levels~~ (dynamic reverb/delay sends from energy curve)
11. ~~Song evaluator~~ (structure, audio, arrangement checks — `src/evaluation/song-evaluator.js`)
12. ~~Handle silence-gap transitions for buildup→drop~~ (10ms fade-out muting)

### Medium Term (Polish)
5. Counter-melody generation
6. Stereo width variation in mixer
7. Per-track activation gain in mixer instead of composer
8. Harmonic rhythm awareness in bass/melody for `accelerating` progressions

### Long Term (Refinement)
9. A/B comparison tool (generate 2 songs, evaluate both, keep better)
10. Style transfer from analyzed stems
11. Melodic harmony evaluation (melody + bass voice leading)

---

## Appendix: Test Coverage

312 tests passing across 5 test files covering the Passion Engine modules:

- `test/arranger.test.js` — energy curves, track activation, drum variation, transitions, bass patterns
- `test/motif-melody.test.js` — seed motifs, development functions, phrase templates, full melody generation, register mapping, breathing
- `test/emotional-chords.test.js` — progression selection, harmonic rhythm, borrowed chords, secondary dominants, chromatic injection
- `test/composer.test.js` — full composition integration tests
- `test/song-evaluator.test.js` — structure checks, audio quality, arrangement analysis, scoring, report formatting
