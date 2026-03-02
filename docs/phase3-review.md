# Phase 3 Review — AI Music Engine

**Date**: 2026-03-02
**State**: Post Phase 1 + Phase 2 (Passion Engine complete)
**Tests**: 400 pass / 3 fail (all EPERM sandbox issues, not code bugs)
**Evaluator scores**: 90–95/100 across all 9 genres (no errors, only warnings)

---

## Executive Summary

The engine is structurally solid. Every genre composes without crashes, renders with proper gain staging (peaks at 0.95), passes clipping/silence/alignment checks, and has a working energy curve system. Phase 1 and 2 delivered real improvements: motif persistence, section-aware mixing, voice leading, pad tracks, and humanization.

**But it still sounds like a music engine, not like music.** The reason is clear from the data: every genre produces the same 6-section structure (`intro→verse→chorus→verse→chorus→outro`), counter-melody never activates (requires verse 3+ but only 2 verses exist), and the timbral palette is limited to basic oscillators. The pieces are *correct* but *samey*.

---

## What's Working Well

### Composition Pipeline (composer.js — 1510 lines)
- Motif persistence: seed motif generated once, developed per section (transpose, invert, fragment, extend, rhythmDisplace, sequence)
- Per-section chord progressions with emotion tags, borrowed chords, secondary dominants
- Bass-chord alignment via `getChordAtBeat()` — 100% root on downbeats across all genres
- Harmonic rhythm variation (whole, half, accelerating) per section type
- Energy curve system drives track activation, gain, and drum variation per bar
- Voice leading smooths chord transitions

### Mixing (mixer.js — 635 lines)
- Section-aware reverb/delay sends (breakdown = 1.6x reverb, drop = 0.3x)
- Stereo width varies per section (intro 0.8, chorus 1.2, drop 1.3, breakdown 1.5)
- Haas delay + mid/side processing for width
- Per-section master bus (drop: harder compression, chorus: brighter EQ)
- Brick-wall limiter with proper gain staging — no clipping in any test
- Genre-specific effect presets for all 9 genres

### Humanization (humanize.js — 410 lines)
- Per-genre presets (swing, velocity variation, timing jitter, ghost notes)
- Accent patterns, velocity curves, dynamic swells
- Genre-specific character: jazz = more swing/drift, trap = tighter quantize

### Evaluation (song-evaluator.js — 389 lines)
- 14 automated checks: structure, audio, harmony, arrangement
- Bass-chord alignment tracking, energy contrast, section variety
- Catches clipping, dead air, over-compression, weak contrast

---

## Critical Issues Found

### Issue 1: Every Genre Uses the Same Structure
**Severity**: HIGH — This is the single biggest reason things sound samey.

All 9 genres produce: `intro → verse → chorus → verse → chorus → outro` (the "simple" structure). The Composer constructor defaults `this.structure = opts.structure || 'simple'` and genre does NOT auto-select structure.

Existing structures that go unused:
- `standard`: adds bridge + 3rd chorus (never auto-selected)
- `edm`: buildup/drop/breakdown (only selected manually in demo scripts)
- `lofi`: verse-heavy with fewer choruses (only selected manually)
- `minimal`: shorter form (never auto-selected)

**Fix**: Map genres to structures automatically:
```
edm/house/dnb/trap → 'edm'
jazz → new 'jazz' structure (AABA)
lofi → 'lofi'
rock → 'standard' (needs a bridge)
pop → 'standard'
hiphop → 'simple' (OK as-is)
```

### Issue 2: Counter-Melody Never Activates
**Severity**: MEDIUM — Feature exists but is dead code in practice.

`addCounterMelody` only triggers on verse occurrence ≥ 3 (in `arranger.js` line 447–448), but the `simple` structure only has 2 verses. Counter-melody is implemented, tested, and wired up — but never heard.

**Fix**: Activate counter-melody on chorus 2+ (or verse 2 in longer structures). It's a shame to leave this unused — it adds real depth.

### Issue 3: Chorus 2 Identical to Chorus 1
**Severity**: MEDIUM — The evaluator warns about this in every single genre.

The evaluator consistently reports: "chorus 2 identical to chorus 1 (both 7 tracks, same intensity)". The second chorus should be the climax — louder, wider, more instrumentation. `getSectionVariation` does set `widenStereo = true` for chorus 2+, but doesn't add tracks or gain.

**Fix**: Chorus 2 should get: counter-melody activation, +1-2dB extra gain, possible octave-up melody, maybe an extra drum fill layer.

### Issue 4: Silent Gaps in Electronic Genres
**Severity**: LOW-MEDIUM — EDM, trap, house, and DnB all have 1 silent gap > 2 seconds.

This likely occurs at section boundaries where the intro has very sparse instrumentation (only 1-2 active tracks at low energy). The silence-gap transition system exists but may not fill these gaps in electronic genres where intros should have a pad drone or kick pattern.

**Fix**: Electronic genre intros should have at minimum a pad sustain or filtered kick loop to avoid dead air.

---

## Structural Observations

### Genre Differentiation Is Shallow
The genres differ in: drum pattern, BPM, effect presets, synth presets, and humanization settings. They do NOT differ in: song structure, section bar counts, melodic approach, chord voicings, or compositional strategy.

A jazz song and a rock song have the same form, same section lengths, same track activation curve. The *timbre* differs but the *composition* is identical. This is the core reason things sound "not great" — real genres have radically different compositional approaches.

### Bar Counts Are Fixed
Every section has a fixed bar count (intro=4, verse=8, chorus=8, bridge=4, etc). Real songs have variable-length sections. A jazz verse might be 12 bars, a pop pre-chorus 2 bars, a DnB drop 16 bars. Fixed bar counts contribute to the formulaic feel.

### The Evaluator Is Too Generous
Scores of 90-95 across all genres feels misleadingly high. The evaluator checks structural and audio correctness but not musical quality. It can't evaluate:
- Melodic interest (is the melody memorable or random?)
- Harmonic sophistication (are the chords interesting?)
- Timbral variety (do sections sound different from each other?)
- Genre authenticity (does the jazz actually sound like jazz?)
- Rhythmic groove (does it make you want to move?)

These are hard to quantify but important. Consider adding proxy metrics: melodic contour variety, interval distribution, rhythmic syncopation density, spectral centroid variation between sections.

### Drum Patterns Are Static Per Song
Each genre gets one drum pattern for the entire song. The `variateDrumPattern()` function adds some per-bar variation, but the core pattern never changes between sections. Real songs: verses have simpler drums, choruses add fills, breakdowns strip to kick only, bridges use half-time.

---

## Track-by-Track Analysis

| Track | Status | Issues |
|-------|--------|--------|
| **Drums** | Working | Static patterns; no section-aware adaptation; no fills at transitions |
| **Chords** | Working | Voice leading added; pad presets working; could use FM/electric piano timbres |
| **Bass** | Working | Chord-aligned; walking bass on non-root beats; could be more genre-specific |
| **Melody** | Working | Motif persistence is excellent; development functions diverse; register could be wider |
| **Counter-melody** | Dead code | Never activates in default structures (needs verse 3+) |
| **Arp** | Working | Genre-specific configs; adds texture; could modulate filter over time |
| **Pad** | Working | Separate from chords; higher octave, darker; adds atmosphere |

---

## Phase 3 Recommendations (Prioritized)

Based on what will make the biggest audible improvement:

### Priority 1: Genre-Specific Song Forms (Your Prompt 5)
This is the single highest-impact change. Map genres to structures automatically, add variable bar counts, add pre-chorus section type. This alone will make each genre sound fundamentally different.

**Additional**: Fix the counter-melody activation threshold so it actually triggers in normal song lengths.

### Priority 2: Adaptive Drum Patterns (Your Prompt 2)
Second biggest audible impact. Drums are the backbone — when they adapt to sections (sparser in verses, fills at transitions, half-time in breakdowns), the whole song breathes differently. Jazz brushes, trap hi-hat rolls, rock half-time — these define genre character.

### Priority 3: Mix Bus Automation (Your Prompt 3)
Filter sweeps on buildups, gain rides on verses, reverb bursts at transitions. This is the difference between "arranged" and "mixed." The infrastructure is already there (section-aware mixing) — this extends it with time-varying effects.

### Priority 4: FM Synthesis (Your Prompt 4)
Electric piano for jazz, metallic leads for EDM, bell accents. This expands the timbral palette beyond basic oscillator shapes. The generator already has a good architecture for adding new synthesis modes.

### Priority 5: Key Modulation (Your Prompt 1)
Bridges shifting to relative minor, final chorus up a half step. This adds harmonic sophistication. The chord system already has per-section progressions — modulation extends this to key changes.

### Priority 6: Real-Time Preview (Your Prompt 6)
Important for workflow but doesn't affect output quality. Best saved for after the musical improvements are in place.

---

## Quick Wins (Could Fix Now)

1. **Auto-select structure by genre** — 10-line change in Composer constructor:
   ```js
   const GENRE_STRUCTURES = {
     pop: 'standard', rock: 'standard', jazz: 'simple',
     edm: 'edm', house: 'edm', dnb: 'edm', trap: 'edm',
     lofi: 'lofi', hiphop: 'simple',
   };
   this.structure = opts.structure || GENRE_STRUCTURES[this.genre] || 'simple';
   ```

2. **Activate counter-melody in chorus 2+** — 3-line change in arranger.js:
   ```js
   if (sectionName === 'chorus' && occurrence >= 2) {
     variation.addCounterMelody = true;
   }
   ```

3. **Add gain boost to final chorus** — already partially there with `extraGain`, just increase the value

4. **Electronic intro pad drone** — ensure pad track is always active in intro for electronic genres

---

## Evaluator Gaps

Checks the evaluator should add for Phase 3:

1. **Genre-structure match**: Does the EDM song use the EDM structure? Does jazz use AABA?
2. **Section variety score**: Are consecutive sections audibly different? (track count, intensity, spectral character)
3. **Melodic contour**: Does the melody go somewhere, or is it flat? (measure interval variance)
4. **Rhythmic interest**: Syncopation density, off-beat hit ratio
5. **Counter-melody presence**: Warn if counter-melody is available but never activated
6. **Stereo width progression**: Is the stereo image wider in choruses than verses?

---

## Test Status

- **400 pass / 3 fail** (all EPERM filesystem sandbox issues)
- No new test regressions from Phase 2 changes
- Test coverage is good for effects, synthesis, and evaluation
- Missing: integration tests for genre→structure mapping, counter-melody activation conditions, section-adaptive drums

---

## Summary

The foundation is rock solid — no crashes, good gain staging, working motif system, section-aware mixing. The gap between "sounds good" and "sounds great" is about **compositional variety**: different structures per genre, adaptive drums, time-varying effects, and richer timbres. Phase 3's prompts are well-targeted at exactly these gaps. Priority order: Song Forms → Adaptive Drums → Mix Automation → FM Synthesis → Modulation → Preview.
