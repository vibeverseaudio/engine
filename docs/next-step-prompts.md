# Next Step Prompts — Phase 3

Phase 1 (Passion Engine: counter-melody, stereo width, bass-chord alignment, evaluation, velocity/dynamics, transitions) and Phase 2 (voice leading, genre preset polish, pad presets, dedicated pad track) are complete. These prompts target the next tier of improvements.

---

## Prompt 1: Key Modulation / Pivot Chords

```
In the AI Music Engine, every song stays in one key from start to finish. Real songs
modulate — bridges often shift up a half step, choruses sometimes borrow from the
relative major/minor. Implement key modulation with pivot chord transitions.

### What to build

1. **In `src/composition/emotional-chords.js`**: Add modulation targets per section type:
   - Bridge: modulate to relative minor/major (3 semitones), or up a half step
   - Final chorus: modulate up a whole step (the "truck driver's gear change")
   - Use pivot chords (chords common to both keys) at the transition point
   - Add `getModulationTarget(key, sectionType)` that returns { newKey, pivotChord }

2. **In `src/composer.js`**: When a section has a modulation target:
   - Insert the pivot chord as the last chord of the previous section
   - Transpose all chord/melody/bass generation to the new key for that section
   - Store the modulated key in section metadata for the mixer

3. **In `src/utils/music-theory.js`**: Add `getRelativeKey(key, mode)` that returns
   the relative major/minor. Add `getCommonChords(key1, key2)` that finds chords
   shared between two keys (pivot chord candidates).

4. **Tests**:
   - getRelativeKey('C', 'major') → 'A' (A minor)
   - getCommonChords returns shared chords between C major and G major
   - Bridge section uses a different key than verse
   - Pivot chord exists in both the old and new key
```

---

## Prompt 2: Adaptive Drum Patterns

```
The AI Music Engine uses static drum pattern templates per genre. Real drummers adapt:
jazz uses brushes, rock switches to half-time in verses, density increases with energy.
Implement section-aware drum pattern adaptation.

### What to build

1. **Pattern density scaling**: In `src/composer.js` generateDrumSection():
   - Low energy (intro/outro): reduce hits by 40% (remove ghost notes + some off-beats)
   - High energy (chorus/drop): add fills on beats 3-4 of the last bar
   - Breakdown: only kick on 1, remove snare entirely

2. **Genre-specific drum character**:
   - Jazz: replace snare hits with brush sweeps (softer attack, longer decay)
   - Rock: half-time snare in verses (snare on 3 only), full-time in choruses
   - DNB: add breakbeat variations (syncopated kick patterns)
   - Trap: 32nd-note hi-hat rolls on every 4th bar (signature trap fill)

3. **In `src/generator.js`**: Add `generateBrushSwipe()` for jazz brush sounds
   (filtered noise with slow attack and medium decay, pitched around 4-8kHz).

4. **In `src/composition/arranger.js`**: Add drum density curves that parallel
   the energy curve — drums should get busier as energy rises.

5. **Tests**:
   - Jazz drum section contains brush-like hits (longer decay than normal snare)
   - Rock verse has half the snare hits of rock chorus
   - Breakdown section has fewer drum hits than verse
   - Trap hi-hat has 32nd-note rolls in fill bars
```

---

## Prompt 3: Mix Bus Automation

```
The AI Music Engine applies static effects to each track. Real mixes automate: filter
sweeps in buildups, gain rides on vocals, reverb tails on transitions. Implement
per-section effect automation in the mixer.

### What to build

1. **Filter sweeps**: In `src/mixer.js`, during buildup sections:
   - Apply a high-pass filter that sweeps from 200Hz to 4kHz over the section
   - On the drop, instantly reset to full frequency
   - This creates the classic "rising" buildup effect

2. **Gain automation**: Per-section gain rides:
   - Verse melody: slight crescendo over each 4-bar phrase
   - Chorus: +2dB boost on melody and chords vs verse
   - Bridge: -3dB on drums, +1dB on pads (more atmospheric)
   - These multiply with the existing section energy curves

3. **Reverb tail automation**:
   - At section boundaries, briefly increase reverb send (200ms burst)
   - This smooths transitions between sections
   - On drop hits, briefly duck reverb for impact clarity

4. **In `src/effects.js`**: Add `sweepFilter(buffer, startFreq, endFreq, sampleRate)`
   that applies a time-varying biquad filter across a buffer.

5. **Tests**:
   - Buildup section has increasing high-frequency content (spectral centroid rises)
   - Drop section's first 100ms has less reverb than steady-state
   - Chorus melody is louder than verse melody
```

---

## Prompt 4: FM Synthesis Mode

```
The AI Music Engine generates audio using additive/subtractive synthesis (oscillators +
filters). FM synthesis can create bell tones, metallic textures, and electric piano sounds
that are impossible with the current approach. Add an FM synthesis mode.

### What to build

1. **In `src/generator.js`**: Add `generateFM(note, opts)`:
   - Carrier + modulator oscillators with frequency ratio and modulation index
   - ADSR envelope on both carrier and modulator independently
   - Common presets: electric piano (ratio 1:1, low index), bell (ratio 1:3.5, high
     index), brass (ratio 1:1, index envelope), metallic (ratio 1:7, high index)
   - Output should be a Float32Array like all other generators

2. **FM presets per genre**:
   - Jazz: electric piano for chords (warm, mellow)
   - EDM: metallic leads and bass
   - Pop: bell-like synth accents
   - Lofi: detuned electric piano with vibrato

3. **In `src/composer.js`**: Use FM synthesis for specific track roles:
   - When genre is jazz, use FM electric piano for chord track
   - Add FM bell hits as accent notes in melody (probabilistic, ~10% of notes)
   - FM bass option for EDM genres (more aggressive than subtractive)

4. **Tests**:
   - generateFM produces valid Float32Array
   - Electric piano preset has softer attack than bell preset
   - FM with modulation index 0 equals pure sine wave
   - Different frequency ratios produce different timbres (spectral centroid differs)
```

---

## Prompt 5: Song Form Variation

```
The AI Music Engine uses fixed song structures (simple, standard, edm, lofi, minimal).
Real songs have more variation: AABA form for jazz, variable bar counts, pre-choruses,
instrumental breaks. Implement flexible song form generation.

### What to build

1. **New structure templates** in `src/composer.js` STRUCTURES:
   - `jazz`: ['intro', 'verse', 'verse', 'bridge', 'verse', 'outro'] (AABA)
   - `progressive`: ['intro', 'verse', 'prechorus', 'chorus', 'verse', 'prechorus',
     'chorus', 'bridge', 'chorus', 'chorus', 'outro']
   - `electronic`: ['intro', 'buildup', 'drop', 'breakdown', 'verse', 'buildup',
     'drop', 'breakdown', 'buildup', 'drop', 'outro']
   - `ballad`: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'outro']

2. **Variable bar counts**: Instead of all sections being 4 bars:
   - Intro/outro: 2-4 bars
   - Verse: 4-8 bars
   - Chorus: 4-8 bars
   - Bridge: 2-4 bars
   - Buildup: 2-4 bars
   - Drop: 4-8 bars
   - Pre-chorus: 2 bars (always short, creates tension)

3. **Pre-chorus section**: New section type in arranger and composer:
   - Higher energy than verse, lower than chorus
   - Rising intensity curve
   - Often uses a different chord progression from both verse and chorus
   - Drum pattern should simplify then build

4. **In `src/composition/arranger.js`**: Handle new section types in energy curves
   and track activation.

5. **Tests**:
   - Jazz structure uses AABA form
   - Pre-chorus has rising energy curve
   - Variable bar counts produce different section durations
   - Progressive structure has more total sections than simple
```

---

## Prompt 6: Real-Time Preview in Web UI

```
The AI Music Engine's web UI composes an entire song before you can hear anything.
For a creative tool, real-time feedback is essential. Add streaming/progressive preview
so users hear sections as they're composed.

### What to build

1. **In `src/web/server.js`**: Add `/api/compose-stream` SSE endpoint:
   - Compose section by section, sending each as it completes
   - Each SSE event contains: section name, audio data (base64 WAV), progress %
   - Client can start playback after the first section arrives
   - Final event includes the complete song metadata

2. **In `web/public/index.html`**: Add streaming playback:
   - When compose starts, show a progress bar with section names
   - As each section arrives, decode and queue it for seamless playback
   - Use Web Audio API's AudioBuffer queue for gapless section concatenation
   - Show waveform visualization building up in real-time
   - Allow stopping mid-compose (abort the SSE connection)

3. **Quick preview mode**: Add a "Preview" button (separate from "Compose"):
   - Generates only the first verse + chorus (2 sections)
   - Uses lower quality settings (fewer bars, simpler patterns)
   - Returns in <2 seconds for instant feedback
   - User can then "Full Compose" if they like the direction

4. **In `src/composer.js`**: Add `composeSection()` as a public method
   (currently it's called internally by compose()). Add `composePreview()`
   that generates a shortened arrangement.

5. **Tests**:
   - SSE endpoint sends events with correct format
   - Preview mode generates exactly 2 sections
   - Streaming compose sends progress percentages 0-100
   - Abort signal stops composition mid-stream
```

---

## Suggested Execution Order

1. **Prompt 5** (Song Form) — Foundation: enables varied structures for all other improvements
2. **Prompt 2** (Adaptive Drums) — Most audible improvement, makes grooves feel alive
3. **Prompt 4** (FM Synthesis) — New timbral palette, especially impactful for jazz/edm
4. **Prompt 3** (Mix Bus Automation) — Polish: makes compositions sound "mixed" vs "arranged"
5. **Prompt 1** (Key Modulation) — Sophistication: makes harmonic language more interesting
6. **Prompt 6** (Real-Time Preview) — UX improvement, great for iteration workflow

Each prompt is independent and can be executed in any order, but this sequence prioritizes "sounds different" → "sounds better" → "works better."
