# The Passion Engine: A Songwriting & Implementation Guide

*What makes music move people, and how to encode it into an algorithmic composer.*

---

## Part 1: The Songwriting Resource — What Passion Actually Is

### The fundamental insight

Music doesn't create emotion through individual notes or chords. It creates emotion through **expectation and surprise**. Every moment in a song either confirms what the listener expects (comfort, resolution, groove) or subverts it (tension, surprise, excitement). Passion is the *ratio* between these two forces, and the *timing* of when you flip between them.

A song that only confirms expectations is boring. A song that only subverts them is chaotic. The sweet spot — the thing we call "passion" — is a song that builds trust through patterns, then breaks them at exactly the right moment.

### The three pillars of emotional music

**1. Tension and Release**

This is the engine of all music. Tension is *wanting something to happen*. Release is *it happening*. Every musical element participates:

- **Harmonic tension**: The V chord wants to resolve to I. The diminished chord is begging to go somewhere. The longer you delay resolution, the more powerful it is when it arrives.
- **Melodic tension**: A note that's not in the chord creates a pull. The 7th scale degree *aches* to resolve up to the root. The 4th wants to fall to the 3rd. These aren't abstractions — they're psychoacoustic phenomena tied to harmonic series relationships.
- **Rhythmic tension**: Syncopation creates expectation. A pattern that establishes a groove, then drops the downbeat, makes the listener's body *anticipate* the missing beat.
- **Arrangement tension**: Stripping instruments away creates a void the listener wants filled. The drop after a buildup. The silence before the final chorus.

**2. Repetition and Variation**

The human brain is a pattern-matching machine. We find deep pleasure in recognizing patterns, and even deeper pleasure in recognizing *variations* of patterns. This is why:

- A melody that repeats once is pleasant. A melody that repeats with a small change is *memorable*. A melody that repeats with the change happening at a different point is *thrilling*.
- The verse-chorus structure works because the chorus is a reward for paying attention through the verse. It's the same motif, elevated.
- The bridge works because it's the "wrong" thing — a departure that makes the return of the chorus feel like coming home.

**3. Arc and Journey**

A passionate song tells a story with its *dynamics*. It starts somewhere, goes somewhere else, and returns transformed. The simplest arc:

```
quiet → building → climax → reflection → resolution
```

But more specifically, the energy of a song should never be flat. Every 4-8 bars, something should change — an instrument enters, a pattern shifts, the harmony moves, the texture thickens or thins. The listener should always feel *motion*, even in the quietest moments.

### Specific musical techniques that encode passion

#### Melody: The voice that sings without words

The most passionate melodies share these traits:

1. **They breathe.** After a phrase of activity, there's silence. The space is where the listener processes what they heard. Think of any vocal melody you love — the singer *pauses*. That pause is doing more emotional work than the notes.

2. **They have a climax.** The highest note in a melody is its emotional peak. In the most effective melodies, this peak happens approximately 2/3 through the phrase (the "golden ratio" of phrasing). The climb to the peak should be gradual; the descent can be faster.

3. **They use neighbor tones and suspensions.** When a melody lands on a non-chord tone and *holds it* before resolving, that's a suspension. It's the musical equivalent of holding someone's gaze for one beat too long. The 4→3 suspension (playing the 4th over a major chord, then resolving to the 3rd) is one of the most emotionally charged moves in all of Western music.

4. **They repeat motifs with variation.** The opening 3-5 notes are the "hook." The rest of the melody is that hook, explored:
   - **Exact repetition** (comfort, recognition)
   - **Transposed** up or down (new context, same shape)
   - **Rhythmically displaced** (same notes, different timing — creates forward motion)
   - **Inverted** (ascending becomes descending — creates contrast)
   - **Fragmented** (just the first 2 notes of the motif — creates anticipation because the listener's brain completes it)
   - **Extended** (the motif plus new material — creates development)

5. **They resolve at phrase boundaries.** The end of a 2-bar phrase should settle on a relatively stable note (chord tone, preferably root or 5th). The end of a 4-bar phrase should feel more conclusive. The end of an 8-bar section should feel like a paragraph ending.

#### Chord progressions: The emotional landscape

Chords don't have fixed emotions, but chord *movements* do:

| Movement | Feeling | Example |
|----------|---------|---------|
| V → I | Resolution, arrival | G → C |
| IV → I | Gentle resolution, hymnal | F → C |
| vi → IV | Melancholy opening, vulnerability | Am → F |
| I → V | Question, lifting | C → G |
| I → vi | Shift to introspection | C → Am |
| IV → iv | The "minor 4" — sudden sadness in major key | F → Fm (in C) |
| ♭VI → ♭VII → I | Epic, anthemic (borrowed from parallel minor) | Ab → Bb → C |
| I → V/vi → vi | Surprise via secondary dominant | C → E → Am |
| ii → V → I | Jazz resolution, sophisticated | Dm → G → C |
| I → ♭III → ♭VII → IV | Modal mixture, dreamy | C → Eb → Bb → F |

**The most important principle**: harmonic rhythm (how fast chords change) is as emotional as chord choice. Two chords per bar = urgency. One chord per two bars = space, weight, letting the melody speak.

#### Arrangement: The architecture of a moment

A professional arrangement uses these principles:

1. **The entrance principle**: Every instrument earns its entrance. Nothing starts at measure 1 (except maybe the first instrument). Each new element is a small event.

2. **The subtraction principle**: Removing an element is as powerful as adding one. Before your biggest moment, take something away. The contrast makes the moment.

3. **The 2-up-1-down rule**: When building energy across sections, add 2 elements, then remove 1. This creates a sense of progression while preventing overcrowding. By the climax, you have maximum density because each section added more than it removed.

4. **The frequency spectrum rule**: At any given moment, you should have:
   - One element dominating the low end (kick or bass, never both at full)
   - One or two elements in the mids (chords, melody)
   - One element adding air/sparkle on top (hats, arp, ambient texture)
   - When everything occupies the same range, the mix becomes mud and the emotional impact is lost.

5. **The contrast principle**: After a loud section, go quiet. After a dense section, go sparse. After fast rhythms, hold a long note. Contrast is what creates the perception of dynamics. A song that's "10 out of 10" the whole time feels like a 5.

---

## Part 2: Diagnosis — Where the Current Engine Falls Short

After reading every line of `composer.js`, `markov-melody.js`, `music-theory.js`, `generator.js`, `mixer.js`, `effects.js`, `humanize.js`, and `genre-presets.js`, here's the honest diagnosis.

### 2.1 Melody (markov-melody.js + composer.js)

**What works:**
- 2nd-order Markov chains with style-specific matrices
- Chord-tone bias on strong beats
- Contour shaping (arch, wave, ascending, flat)
- Phrase boundary settling
- Motif system exists

**What's broken:**
- **Motifs are optional and weak.** 50% chance of appearing per bar, and when they do, it's a raw copy/transpose of the first 4-9 notes. Real motifs need *guaranteed* repetition with *structured* variation (exact → transposed → rhythmically displaced → fragmented).
- **No melodic climax.** There's no concept of "the highest note should be special." The contour bias gently nudges up or down, but doesn't create a single powerful peak moment.
- **No breathing.** Rests happen randomly via the rhythm Markov chain. There's no deliberate silence after a phrase climax, no call-and-response structure.
- **No tension notes.** The chord-tone bias is a flat 2x multiplier on strong beats. There's no concept of *suspensions* (non-chord tone held across a beat, then resolving), *appoggiaturas* (hitting a dissonant note then stepping to a chord tone), or *passing tones* (chromatic approaches).
- **Fixed note duration.** Every melody note is `stepDuration * 2` (an 8th note). Real melodies vary note lengths dramatically — a held half note at a climax, rapid 16ths in a run, dotted rhythms for swing.
- **No register awareness.** The melody can wander anywhere in the 3-octave range with no sense of "this section should be higher/lower." Verse melodies should sit lower; chorus melodies should soar.
- **Rhythm independent of pitch.** The rhythm and pitch sequences are generated separately and then married. But in real music, high notes tend to be longer, leaps tend to fall on strong beats, and descending runs tend to accelerate.

### 2.2 Chord Progressions (music-theory.js + composer.js)

**What works:**
- 8 progression templates covering major genres
- 7th chords for jazz/lofi
- Scale-degree-based derivation

**What's broken:**
- **One progression per song.** The same 4 chords cycle for every section. Real songs use different progressions (or variations) per section — the verse might be i-VI-III-VII while the chorus is I-V-vi-IV (relative major for the lift).
- **No borrowed chords / modal mixture.** The `dark` progression uses natural minor, but there's no way to *borrow* a chord from parallel minor within a major key (the ♭VI, ♭VII, iv that create those goosebump moments).
- **No secondary dominants.** V/vi (the E major chord in C major) is one of the most emotionally powerful tools, creating a moment of surprise before vi. Not available.
- **No harmonic rhythm variation.** Every chord lasts exactly one bar. Can't do 2 chords per bar for urgency, or a chord sustained for 2 bars for weight.
- **No sus chords or passing chords.** sus4→major resolution is one of the most "passionate" sounds in pop music. Not used despite being defined in CHORD_TYPES.
- **No chord extensions beyond 7ths.** 9ths, 11ths, and 13ths add the sophisticated color that separates "student recital" from "professional."

### 2.3 Arrangement (composer.js)

**What works:**
- Section intensity values (intro:0.3 → chorus:0.9 → drop:1.0)
- Genre-specific song structures
- Conditional track inclusion (melody only in chorus/drop/bridge)

**What's broken:**
- **Binary track inclusion.** A track is either fully present or absent. No gradual fade-ins, no filter sweeps to introduce an element, no "hats enter at step 5 of verse 2."
- **No per-track intensity curves.** Intensity is a single scalar applied to everything. Can't have drums at full energy while the pad pulls back, or bass dropping out for 2 beats before a downbeat.
- **No transitions.** Sections change instantly. No drum fills before a chorus. No reverse cymbal into a drop. No filter sweep. No ritardando. The transitions between sections are where the *drama* lives.
- **No variation between repeated sections.** Verse 1 and Verse 2 are byte-for-byte identical. Real songs add elements to repeated sections — Verse 2 might add hi-hats, a counter-melody, or a busier bass pattern.
- **No drops or lifts.** The EDM structure has "buildup" and "drop" sections, but the transition between them is just an intensity change. There's no actual silence/filter/riser before the drop hits.
- **Drum patterns are static.** Same 1-bar pattern loops for the entire section. No fills at bar 4 or bar 8. No pattern variation (open hats on bar 4, extra kick before the next section).
- **No instrument layering logic.** Nothing controls which instruments play *together*. In a real arrangement, kick+bass are tight, pad+arp alternate, melody solos over sparse backing.

### 2.4 Sound Design (generator.js)

**What works:**
- Multiple bass types (sub, pluck, reese, acid)
- Pad with unison detuning and LFO modulation
- SVF filter with resonance
- Vibrato on synth leads
- ADSR envelopes

**What's broken:**
- **Static timbres.** Once a note starts, its harmonic content doesn't evolve (except the filter envelope on bass/pad). Real sounds shift character over time — a string attack starts harsh and mellows, a brass swell gets brighter as it gets louder.
- **No velocity→timbre mapping.** Harder-hit notes should be brighter (higher filter cutoff), not just louder. This is fundamental to how real instruments respond.
- **No layering in the synth generator.** The pad has multi-voice unison, but the lead synth is a single oscillator. Even basic analog synths use 2-3 oscillators with different waveforms.
- **No noise layer on attacks.** Adding a tiny burst of filtered noise to the first 10-30ms of any synth note makes it sound dramatically more "real." This simulates the bow noise, hammer noise, or breath noise of acoustic instruments.
- **No portamento/glide.** Notes transition instantly to new pitches. Even a 10-30ms pitch slide between notes adds enormous expressiveness.
- **Kick is generic.** The sine-wave pitch drop kick works for EDM but every genre gets the same sound. Rock needs a beater transient, hip-hop needs a longer sub tail, trap needs a distorted punch.

---

## Part 3: The Implementation Plan

### Architecture overview

The Passion Engine is a set of new modules that slot into the existing pipeline without breaking anything. Each can be implemented and tested independently.

```
┌─────────────────────────────────────────────────────────┐
│                    composer.js (enhanced)                │
│                                                         │
│  ┌───────────────┐  ┌────────────────┐  ┌───────────┐  │
│  │ MotifMelody   │  │ EmotionalChords│  │ Arranger  │  │
│  │ (new module)  │  │ (new module)   │  │ (new mod) │  │
│  └───────┬───────┘  └───────┬────────┘  └─────┬─────┘  │
│          │                  │                  │        │
│          ▼                  ▼                  ▼        │
│  ┌───────────────┐  ┌────────────────┐  ┌───────────┐  │
│  │ MarkovMelody  │  │ music-theory   │  │ humanize  │  │
│  │ (enhanced)    │  │ (enhanced)     │  │ (same)    │  │
│  └───────────────┘  └────────────────┘  └───────────┘  │
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │              generator.js (enhanced)               │  │
│  │  + velocity→timbre  + noise transients  + glide   │  │
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### Module 1: `composition/motif-melody.js` — Motif-Based Melody System

**Why this matters most:** The melody is the human element. It's what people hum. A melody built on motifs with real phrasing will single-handedly transform the output from "algorithmic" to "musical."

**Core concept:** Instead of generating a flat sequence of Markov notes, generate *phrases* built from *motifs* with *deliberate structure*.

```javascript
// ─── Data Structures ────────────────────────────────────

/**
 * A Motif is the atomic unit of melody — a short, memorable pitch+rhythm idea.
 *
 * Example motif for "Somewhere Over the Rainbow" opening:
 * {
 *   intervals: [0, 12, 11, 7, 9, 7],  // scale degrees relative to start
 *   rhythm: [4, 4, 2, 2, 4, 2],        // durations in 16th-note units
 *   contour: 'arch'                     // leap up, step down
 * }
 */

/**
 * A Phrase is a complete musical sentence (typically 2 or 4 bars).
 * Built from motif statements and developments.
 *
 * Structure: [statement, response, development, resolution]
 *
 * Each slot can contain:
 * - 'state': exact motif repetition
 * - 'transpose': motif shifted up/down
 * - 'invert': motif intervals flipped
 * - 'fragment': first 2-3 notes of motif
 * - 'extend': motif + new tail
 * - 'rhythmDisplace': same pitches, different rhythm
 * - 'sequence': motif repeated at successive scale degrees
 * - 'rest': deliberate silence (breathing room)
 */

// ─── Phrase Templates (the "sentence structures" of melody) ─────

const PHRASE_TEMPLATES = {
  // "Question and Answer" — the most fundamental melodic structure.
  // Statement ends unresolved (on 5th or 2nd), response resolves (to root or 3rd).
  questionAnswer: {
    slots: ['state', 'rest', 'transpose', 'rest'],
    resolution: { target: 'root', approach: 'step' },
    breathAfter: [0, 2],  // Rest after slot 0 and slot 2
  },

  // "Call and Response" — motif, then variation that echoes it.
  callResponse: {
    slots: ['state', 'invert', 'state', 'fragment'],
    resolution: { target: 'chord3rd', approach: 'suspension' },
    breathAfter: [1, 3],
  },

  // "Build to Climax" — each statement reaches higher.
  buildClimax: {
    slots: ['state', 'transpose+2', 'transpose+4', 'descend'],
    resolution: { target: 'root', approach: 'leap' },
    breathAfter: [3],
    climaxSlot: 2,  // The peak should happen here
  },

  // "Developing Variation" — Schoenberg's concept. Each statement
  // keeps one element and changes another.
  developingVariation: {
    slots: ['state', 'rhythmDisplace', 'fragment', 'extend'],
    resolution: { target: 'root', approach: 'step' },
    breathAfter: [1],
  },

  // "Sequence" — motif repeated at different scale degrees (very effective).
  // Think: "My Heart Will Go On" verse melody stepping up.
  sequence: {
    slots: ['state', 'sequence+1', 'sequence+2', 'resolve'],
    resolution: { target: 'chord5th', approach: 'step' },
    breathAfter: [3],
    climaxSlot: 2,
  },
};

// ─── Motif Generation ───────────────────────────────────

/**
 * Generate a seed motif that has inherent melodic interest.
 *
 * Principles encoded:
 * 1. Start on a chord tone (stability)
 * 2. Include at least one "tension" note (non-chord tone)
 * 3. Include at least one leap (interval ≥ 3 scale degrees) for interest
 * 4. Stepwise motion predominates (intervals of 1-2 scale degrees)
 * 5. Leaps are "resolved" — a leap in one direction is followed by
 *    stepwise motion in the opposite direction
 * 6. Length: 3-6 notes (short enough to be memorable)
 */
function generateSeedMotif(chord, scale, genre) {
  // Genre-specific tendencies
  const config = GENRE_MOTIF_CONFIG[genre] || GENRE_MOTIF_CONFIG.pop;

  const length = config.motifLength[0] +
    Math.floor(Math.random() * (config.motifLength[1] - config.motifLength[0]));

  const intervals = [0]; // Start on reference note
  const rhythm = [config.defaultDuration]; // First note duration

  let hasLeap = false;
  let hasTension = false;
  let lastInterval = 0;

  for (let i = 1; i < length; i++) {
    let interval;

    // After a leap, resolve stepwise in opposite direction
    if (Math.abs(lastInterval) >= 3) {
      interval = lastInterval > 0 ? pick([-1, -2]) : pick([1, 2]);
    }
    // Ensure at least one leap for interest
    else if (!hasLeap && i >= length - 2) {
      interval = pick(config.leapIntervals);
      hasLeap = true;
    }
    // Normal: mostly stepwise with occasional leaps
    else {
      const weights = config.intervalWeights;
      interval = weightedPick(weights);
      if (Math.abs(interval) >= 3) hasLeap = true;
    }

    intervals.push(intervals[i-1] + interval);
    lastInterval = interval;

    // Rhythm: longer notes on leaps, shorter on steps
    const duration = Math.abs(interval) >= 3
      ? config.leapDuration
      : pick(config.stepDurations);
    rhythm.push(duration);
  }

  return { intervals, rhythm, length };
}

const GENRE_MOTIF_CONFIG = {
  pop: {
    motifLength: [4, 6],
    defaultDuration: 4,     // quarter note in 16ths
    leapDuration: 4,        // hold after a leap
    stepDurations: [2, 2, 4, 2], // mix of 8ths and quarters
    leapIntervals: [-4, -3, 3, 4, 5], // includes 4ths and 5ths
    intervalWeights: {       // weighted random for step selection
      '-2': 0.12, '-1': 0.25, '0': 0.05, '1': 0.30, '2': 0.15, '3': 0.08, '-3': 0.05,
    },
  },
  lofi: {
    motifLength: [3, 5],
    defaultDuration: 4,
    leapDuration: 6,        // longer holds for dreamy feel
    stepDurations: [2, 4, 4, 6], // more sustained
    leapIntervals: [-3, 3, 4, -4],
    intervalWeights: {
      '-2': 0.15, '-1': 0.30, '0': 0.10, '1': 0.25, '2': 0.12, '3': 0.05, '-3': 0.03,
    },
  },
  edm: {
    motifLength: [3, 4],    // shorter, punchier
    defaultDuration: 2,     // 8th notes
    leapDuration: 2,
    stepDurations: [1, 2, 2, 1], // lots of 16ths
    leapIntervals: [-5, -4, 4, 5, 7], // bigger leaps, octaves
    intervalWeights: {
      '-3': 0.08, '-2': 0.12, '-1': 0.15, '0': 0.05, '1': 0.20, '2': 0.15, '3': 0.15, '4': 0.10,
    },
  },
  hiphop: {
    motifLength: [3, 5],
    defaultDuration: 3,     // triplet feel
    leapDuration: 4,
    stepDurations: [2, 3, 2, 4],
    leapIntervals: [-3, -4, 3, 5],
    intervalWeights: {
      '-2': 0.10, '-1': 0.20, '0': 0.15, '1': 0.25, '2': 0.15, '3': 0.10, '-3': 0.05,
    },
  },
};

// ─── Motif Development Functions ─────────────────────────

function transposeMotif(motif, scaleDegrees) {
  return {
    ...motif,
    intervals: motif.intervals.map(i => i + scaleDegrees),
  };
}

function invertMotif(motif) {
  const center = motif.intervals[0];
  return {
    ...motif,
    intervals: motif.intervals.map(i => center - (i - center)),
  };
}

function fragmentMotif(motif, keepNotes = 2) {
  return {
    intervals: motif.intervals.slice(0, keepNotes),
    rhythm: motif.rhythm.slice(0, keepNotes),
    length: keepNotes,
  };
}

function extendMotif(motif, extraNotes, scale) {
  // Add 2-3 notes that resolve the motif toward a target
  const lastNote = motif.intervals[motif.intervals.length - 1];
  const extension = [];
  const extRhythm = [];

  let current = lastNote;
  for (let i = 0; i < extraNotes; i++) {
    // Step toward zero (resolution)
    const step = current > 0 ? -1 : current < 0 ? 1 : 0;
    current += step;
    extension.push(current);
    extRhythm.push(i === extraNotes - 1 ? 6 : 2); // Long final note
  }

  return {
    intervals: [...motif.intervals, ...extension],
    rhythm: [...motif.rhythm, ...extRhythm],
    length: motif.length + extraNotes,
  };
}

function rhythmDisplaceMotif(motif, displacement = 2) {
  // Same pitches, shifted rhythmically by `displacement` 16th notes
  // This means the phrase starts later — creating syncopation
  const newRhythm = [displacement, ...motif.rhythm.slice(0, -1)];
  return { ...motif, rhythm: newRhythm };
}

function sequenceMotif(motif, stepUp) {
  // Repeat at successive scale degrees (musical "sequence")
  return transposeMotif(motif, stepUp);
}

// ─── The Climax System ──────────────────────────────────

/**
 * Every good melody has ONE moment that's the highest, loudest,
 * most emotionally intense. The climax system ensures this.
 *
 * Rules:
 * 1. The climax note should be the highest pitch in the melody
 * 2. It should fall approximately 2/3 through the phrase (or section)
 * 3. It should be approached by step (ascending), not leap
 * 4. It should be held longer than surrounding notes
 * 5. It should be followed by descent (release/resolution)
 * 6. Velocity should peak here
 */
function applyClimaxToPhrase(phrase, climaxPosition, scaleRange) {
  const climaxDegree = scaleRange - 1; // Highest available scale degree

  // Find the note at the climax position
  let noteIndex = 0;
  let stepCount = 0;
  for (let i = 0; i < phrase.events.length; i++) {
    stepCount += phrase.events[i].duration;
    if (stepCount >= climaxPosition) {
      noteIndex = i;
      break;
    }
  }

  // Set the climax note to the peak
  phrase.events[noteIndex].scaleDegree = climaxDegree;
  phrase.events[noteIndex].duration = Math.max(phrase.events[noteIndex].duration, 4);
  phrase.events[noteIndex].velocity = 1.0;
  phrase.events[noteIndex].isClimax = true;

  // Ensure approach is stepwise (fix the 2-3 notes before climax)
  for (let i = Math.max(0, noteIndex - 3); i < noteIndex; i++) {
    const stepsToClimax = noteIndex - i;
    phrase.events[i].scaleDegree = climaxDegree - stepsToClimax;
  }

  // Ensure descent after climax
  for (let i = noteIndex + 1; i < Math.min(phrase.events.length, noteIndex + 4); i++) {
    const stepsFromClimax = i - noteIndex;
    phrase.events[i].scaleDegree = climaxDegree - stepsFromClimax;
  }

  return phrase;
}

// ─── The Breathing System ───────────────────────────────

/**
 * Insert deliberate rests that make the melody feel alive.
 *
 * Rules:
 * 1. After a climax note: always rest (let it ring, then silence)
 * 2. At phrase boundaries (every 8 or 16 steps): rest 2-4 steps
 * 3. After a sequence of 4+ consecutive notes: brief rest (1-2 steps)
 * 4. Before a new motif statement: rest (creates anticipation)
 * 5. Call-and-response: rest between call and response
 */
function insertBreathing(events, totalSteps, breathingConfig) {
  const {
    afterClimax = 4,         // Steps of rest after the climax
    phraseBoundary = 2,      // Steps of rest at phrase boundaries
    afterRun = 1,            // Steps of rest after consecutive notes
    beforeMotif = 2,         // Steps of rest before new motif statement
    maxConsecutive = 6,      // Max consecutive notes before forced rest
  } = breathingConfig;

  const result = [];
  let consecutiveNotes = 0;

  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    // After climax: insert rest
    if (events[i-1]?.isClimax) {
      result.push({ type: 'rest', duration: afterClimax });
      consecutiveNotes = 0;
    }

    // At phrase boundaries (every 32 steps = 2 bars)
    const stepPosition = result.reduce((sum, e) => sum + (e.duration || 0), 0);
    if (stepPosition > 0 && stepPosition % 32 < 2) {
      result.push({ type: 'rest', duration: phraseBoundary });
      consecutiveNotes = 0;
    }

    // After too many consecutive notes
    if (event.type !== 'rest' && consecutiveNotes >= maxConsecutive) {
      result.push({ type: 'rest', duration: afterRun });
      consecutiveNotes = 0;
    }

    result.push(event);
    if (event.type !== 'rest') consecutiveNotes++;
    else consecutiveNotes = 0;
  }

  return result;
}

// ─── Section-Aware Register ─────────────────────────────

/**
 * Control what octave/register the melody inhabits per section.
 *
 * Verse: lower register (intimate, conversational)
 * Pre-chorus: middle register, ascending trend
 * Chorus: upper register (soaring, powerful)
 * Bridge: variable (can go either way for contrast)
 *
 * This is implemented as a register offset applied to the motif.
 */
const SECTION_REGISTER = {
  intro:     { offset: 0, range: 6 },    // Narrow, centered
  verse:     { offset: -2, range: 8 },    // Lower, moderate range
  chorus:    { offset: 3, range: 10 },    // Higher, wide range
  bridge:    { offset: -1, range: 7 },    // Slightly lower, moderate
  drop:      { offset: 2, range: 12 },    // High, widest range
  buildup:   { offset: 0, range: 6 },     // Building, narrow→wide
  breakdown: { offset: -3, range: 5 },    // Low, very narrow
  outro:     { offset: 0, range: 6 },     // Settling back
};
```

### Module 2: `composition/emotional-chords.js` — Emotional Harmony System

**Why this matters:** Chord progressions are the "color" of the song. The right progression can make someone cry; the wrong one just fills space.

```javascript
// ─── Emotional Progression Database ─────────────────────

/**
 * Instead of one progression per song, we provide per-SECTION
 * progressions tagged by emotional function.
 *
 * Each entry has:
 * - chords: scale degree + quality pairs
 * - emotion: what it feels like
 * - energy: 0-1 how "big" it feels
 * - tension: 0-1 how much harmonic tension
 * - resolution: does it feel resolved at the end?
 */

const SECTION_PROGRESSIONS = {
  // ─── Verse progressions (lower energy, storytelling) ───
  verse: [
    {
      name: 'gentle-question',
      chords: [[1,'major'], [5,'major'], [6,'minor'], [4,'major']],
      emotion: 'hopeful',
      energy: 0.4,
      harmonicRhythm: 'whole',  // one chord per bar
    },
    {
      name: 'introspective',
      chords: [[6,'minor'], [4,'major'], [1,'major'], [5,'major']],
      emotion: 'reflective',
      energy: 0.3,
      harmonicRhythm: 'whole',
    },
    {
      name: 'moody-minor',
      chords: [[1,'minor'], [4,'minor'], [6,'major'], [5,'major']],
      emotion: 'brooding',
      energy: 0.4,
      harmonicRhythm: 'whole',
    },
    {
      name: 'jazz-walk',
      chords: [[2,'minor7'], [5,'dom7'], [1,'major7'], [6,'minor7']],
      emotion: 'sophisticated',
      energy: 0.3,
      harmonicRhythm: 'whole',
    },
  ],

  // ─── Chorus progressions (higher energy, emotional payoff) ───
  chorus: [
    {
      name: 'anthemic-lift',
      chords: [[1,'major'], [5,'major'], [6,'minor'], [4,'major']],
      emotion: 'triumphant',
      energy: 0.8,
      harmonicRhythm: 'whole',
    },
    {
      name: 'emotional-peak',
      // The ♭VI → ♭VII → I (borrowed chords) — the "epic" sound
      chords: [[4,'major'], [5,'major'], [6,'minor'], [1,'major']],
      emotion: 'soaring',
      energy: 0.9,
      harmonicRhythm: 'whole',
    },
    {
      name: 'bittersweet-chorus',
      // Major key but using the minor iv — "Creep" / "Radiohead" move
      chords: [[1,'major'], [3,'major'], [4,'major'], [4,'minor']],
      emotion: 'bittersweet',
      energy: 0.7,
      harmonicRhythm: 'whole',
      // Note: chord 3 here means ♭III (borrowed from parallel minor)
      borrowedChords: { 2: 'parallelMinor' }, // index 2 = ♭III
    },
    {
      name: 'driving-chorus',
      chords: [[1,'major'], [4,'major'], [1,'major'], [5,'major']],
      emotion: 'energetic',
      energy: 0.8,
      harmonicRhythm: 'half', // 2 chords per bar for urgency
    },
  ],

  // ─── Bridge progressions (departure, contrast) ───
  bridge: [
    {
      name: 'surprise-bridge',
      // Start on the relative minor, move through unexpected territory
      chords: [[6,'minor'], [2,'minor'], [5,'dom7'], [1,'major']],
      emotion: 'searching',
      energy: 0.5,
      harmonicRhythm: 'whole',
    },
    {
      name: 'suspended-bridge',
      // Heavy use of sus chords for floating, unresolved feeling
      chords: [[4,'sus4'], [4,'major'], [1,'sus2'], [1,'major']],
      emotion: 'ethereal',
      energy: 0.4,
      harmonicRhythm: 'double', // one chord per 2 bars (spacious)
    },
    {
      name: 'dark-detour',
      chords: [[4,'minor'], [1,'major'], [5,'dom7'], [6,'minor']],
      emotion: 'dramatic',
      energy: 0.6,
      harmonicRhythm: 'whole',
    },
  ],

  // ─── Intro/Outro (establishing mood or winding down) ───
  intro: [
    {
      name: 'open-space',
      chords: [[1,'major7'], [4,'major7']],
      emotion: 'spacious',
      energy: 0.2,
      harmonicRhythm: 'double',
    },
    {
      name: 'mysterious-open',
      chords: [[6,'minor7'], [4,'major7']],
      emotion: 'mysterious',
      energy: 0.2,
      harmonicRhythm: 'double',
    },
  ],
};

// ─── Harmonic Rhythm Strategies ──────────────────────────

/**
 * Controls how many beats a chord sustains.
 * This single parameter has enormous emotional impact.
 */
const HARMONIC_RHYTHM = {
  // One chord per 2 bars (8 beats) — spacious, heavy, epic
  double: { beatsPerChord: 8, description: 'spacious' },
  // One chord per bar (4 beats) — standard, balanced
  whole: { beatsPerChord: 4, description: 'standard' },
  // Two chords per bar (2 beats) — urgent, driving, energetic
  half: { beatsPerChord: 2, description: 'urgent' },
  // Accelerating: starts spacious, speeds up toward cadence
  accelerating: {
    beatsPerChord: [8, 4, 2, 2], // per chord in progression
    description: 'building',
  },
};

// ─── Borrowed Chord / Modal Mixture System ───────────────

/**
 * The "goosebump generator." Borrowed chords come from the
 * parallel minor (or major) key and create unexpected color.
 *
 * In C major:
 * - ♭III = E♭ major (from C minor) — dreamy, surprising
 * - ♭VI = A♭ major (from C minor) — epic, cinematic
 * - ♭VII = B♭ major (from C minor) — powerful, defiant
 * - iv = F minor (from C minor) — sad, melancholic in major context
 *
 * Implementation: When the progression calls for a borrowed chord,
 * look up the chord from the parallel key instead.
 */
function getBorrowedChord(key, degree, borrowFrom = 'parallelMinor') {
  if (borrowFrom === 'parallelMinor') {
    const minorScale = getScale(key, 'minor');
    const root = minorScale[(degree - 1) % minorScale.length];
    // In minor, the ♭III, ♭VI, ♭VII are major
    const quality = [3, 6, 7].includes(degree) ? 'major' : 'minor';
    return { root, type: quality, notes: getChord(root, quality, 3) };
  }
}

// ─── Secondary Dominants ─────────────────────────────────

/**
 * A secondary dominant is the V chord of a chord that ISN'T the I.
 * It creates a momentary feeling of "arriving" at a new key.
 *
 * V/vi (in C: E major → Am) is the most common and powerful.
 * It's the "surprise before the sad part."
 *
 * V/IV (in C: C7 → F) is also common — bluesy, forward-moving.
 * V/V (in C: D major → G) — bright, adds momentum.
 * V/ii (in C: A major → Dm) — jazzy, unexpected.
 */
function getSecondaryDominant(key, targetDegree) {
  const scale = getScale(key, 'major');
  const targetRoot = scale[(targetDegree - 1) % scale.length];
  // The V of the target is a perfect 5th above it
  const targetSemitone = NOTE_MAP[targetRoot];
  const domRoot = NOTE_NAMES[(targetSemitone + 7) % 12]; // P5 above
  return {
    root: domRoot,
    type: 'dom7',
    notes: getChord(domRoot, 'dom7', 3),
    function: `V/${targetDegree}`,
  };
}

// ─── Progression Selection Logic ─────────────────────────

/**
 * Choose progressions for each section that create emotional contrast.
 *
 * Key principle: verse and chorus should feel DIFFERENT.
 * If the verse is minor/brooding, the chorus should be major/lifting.
 * If the verse is gentle/major, the chorus can go bittersweet or driving.
 */
function selectProgressionsForSong(genre, mood = 'balanced') {
  const verseOptions = SECTION_PROGRESSIONS.verse;
  const chorusOptions = SECTION_PROGRESSIONS.chorus;
  const bridgeOptions = SECTION_PROGRESSIONS.bridge;

  // Select verse
  const verse = selectByMood(verseOptions, genre, mood);

  // Select chorus that contrasts with verse
  const chorus = selectContrastingChorus(chorusOptions, verse, genre);

  // Select bridge that departs from both
  const bridge = selectByMood(bridgeOptions, genre, 'contrast');

  return { verse, chorus, bridge, intro: selectByMood(SECTION_PROGRESSIONS.intro, genre, mood) };
}

function selectContrastingChorus(options, verse, genre) {
  // If verse is low energy, prefer high energy chorus
  const targetEnergy = verse.energy < 0.5 ? 0.8 : 0.7;

  // If verse resolves, chorus can be more open-ended (and vice versa)
  const scored = options.map(opt => {
    let score = Math.random() * 0.3; // Some variety
    score += Math.abs(opt.energy - targetEnergy) < 0.2 ? 2 : 0;
    // Prefer different emotion than verse
    score += opt.emotion !== verse.emotion ? 1 : 0;
    return { progression: opt, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].progression;
}
```

### Module 3: `composition/arranger.js` — Dynamic Arrangement Engine

**Why this matters:** This is the "director" — it decides *when* instruments enter and exit, *what changes* between sections, and *how* transitions happen. Even mediocre melodies and chords become compelling with great arrangement.

```javascript
// ─── Energy Curve System ─────────────────────────────────

/**
 * An energy curve maps the entire song to a 0-1 energy value
 * at every bar. This drives everything else.
 *
 * Instead of fixed per-section intensities, the curve flows
 * smoothly and can have micro-dynamics within sections.
 */
function generateEnergyCurve(structure, genre) {
  const bars = [];
  let currentEnergy = 0.0;

  for (const section of structure) {
    const sectionBars = getSectionBars(section);
    const targetEnergy = SECTION_TARGET_ENERGY[section] || 0.5;
    const rampType = SECTION_ENERGY_SHAPE[section] || 'linear';

    for (let bar = 0; bar < sectionBars; bar++) {
      const progress = bar / sectionBars;
      let energy;

      switch (rampType) {
        case 'ramp-up':
          // Gradual build within section
          energy = currentEnergy + (targetEnergy - currentEnergy) * progress;
          break;
        case 'ramp-down':
          energy = currentEnergy - (currentEnergy - targetEnergy) * progress;
          break;
        case 'peak-mid':
          // Peak at 2/3 through, then settle
          energy = progress < 0.66
            ? currentEnergy + (targetEnergy - currentEnergy) * (progress / 0.66)
            : targetEnergy - (targetEnergy - currentEnergy) * 0.3 * ((progress - 0.66) / 0.34);
          break;
        case 'sustain':
          energy = targetEnergy;
          break;
        case 'drop':
          // Instant jump to target energy
          energy = bar === 0 ? targetEnergy : targetEnergy;
          break;
        default:
          energy = targetEnergy;
      }

      bars.push({
        bar: bars.length,
        section,
        energy: Math.max(0, Math.min(1, energy)),
        isTransitionBar: bar >= sectionBars - 1,
      });
    }

    currentEnergy = bars[bars.length - 1].energy;
  }

  return bars;
}

const SECTION_TARGET_ENERGY = {
  intro: 0.25, verse: 0.5, chorus: 0.85, bridge: 0.4,
  buildup: 0.7, drop: 1.0, breakdown: 0.2, outro: 0.15,
};

const SECTION_ENERGY_SHAPE = {
  intro: 'ramp-up',
  verse: 'ramp-up',
  chorus: 'sustain',
  bridge: 'peak-mid',
  buildup: 'ramp-up',
  drop: 'drop',        // Instant full energy
  breakdown: 'ramp-down',
  outro: 'ramp-down',
};

// ─── Track Activation Rules ──────────────────────────────

/**
 * Instead of all-or-nothing track inclusion, define WHEN each
 * instrument enters and exits based on energy level.
 *
 * Each track has:
 * - enterEnergy: minimum energy for this track to play
 * - exitEnergy: energy below which it drops out
 * - fadeInBars: how many bars to fade in (0 = instant)
 * - priority: which tracks enter first as energy builds
 */
const TRACK_ACTIVATION = {
  pop: {
    kick:   { enterEnergy: 0.20, fadeInBars: 0, priority: 1 },
    bass:   { enterEnergy: 0.25, fadeInBars: 1, priority: 2 },
    hihat:  { enterEnergy: 0.35, fadeInBars: 0, priority: 3 },
    snare:  { enterEnergy: 0.30, fadeInBars: 0, priority: 3 },
    chords: { enterEnergy: 0.15, fadeInBars: 2, priority: 2 },
    melody: { enterEnergy: 0.45, fadeInBars: 0, priority: 5 },
    pad:    { enterEnergy: 0.10, fadeInBars: 4, priority: 1 }, // First in, slow fade
    arp:    { enterEnergy: 0.55, fadeInBars: 1, priority: 6 }, // Last to enter
  },
  edm: {
    kick:   { enterEnergy: 0.30, fadeInBars: 0, priority: 1 },
    bass:   { enterEnergy: 0.35, fadeInBars: 0, priority: 2 },
    hihat:  { enterEnergy: 0.20, fadeInBars: 0, priority: 2 },
    snare:  { enterEnergy: 0.40, fadeInBars: 0, priority: 3 },
    chords: { enterEnergy: 0.25, fadeInBars: 2, priority: 2 },
    melody: { enterEnergy: 0.50, fadeInBars: 0, priority: 4 },
    pad:    { enterEnergy: 0.10, fadeInBars: 4, priority: 1 },
    arp:    { enterEnergy: 0.30, fadeInBars: 1, priority: 3 },
  },
  // ... other genres
};

/**
 * For each bar in the energy curve, determine which tracks
 * are active and at what gain level.
 */
function resolveTrackActivation(energyCurve, genre) {
  const rules = TRACK_ACTIVATION[genre] || TRACK_ACTIVATION.pop;

  return energyCurve.map(({ bar, energy, section }) => {
    const activeTracks = {};

    for (const [track, rule] of Object.entries(rules)) {
      if (energy >= rule.enterEnergy) {
        // Track is active. Calculate gain based on energy and fade.
        let gain = Math.min(1, (energy - rule.enterEnergy) / 0.2);

        // Apply fade-in over multiple bars
        if (rule.fadeInBars > 0) {
          // How many bars ago did we cross the threshold?
          // (Would need lookback in real implementation)
          gain = Math.min(gain, 1.0); // Simplified for sketch
        }

        activeTracks[track] = { gain, active: true };
      } else {
        activeTracks[track] = { gain: 0, active: false };
      }
    }

    return { bar, section, energy, tracks: activeTracks };
  });
}

// ─── Transition System ───────────────────────────────────

/**
 * Transitions are the DRAMA between sections.
 * Without them, every section change feels like a cut-edit in a movie.
 * With them, the song flows.
 */
const TRANSITIONS = {
  // A drum fill replaces the last 1-2 beats of the outgoing section
  drumFill: {
    trigger: ['verse→chorus', 'verse→bridge', 'buildup→drop'],
    duration: 2, // beats before section boundary
    generate(stepDuration, barSamples, intensity) {
      // Snare roll: increasing density toward the downbeat
      const steps = 8; // Last 2 beats = 8 16th notes
      const events = [];
      for (let i = 0; i < steps; i++) {
        const velocity = 0.3 + (i / steps) * 0.7 * intensity;
        events.push({ step: i, velocity, instrument: 'snare' });
        // Add ghost notes on 16th subdivisions as density increases
        if (i >= steps/2 && i % 2 === 1) {
          events.push({ step: i, velocity: velocity * 0.4, instrument: 'snare' });
        }
      }
      return events;
    },
  },

  // Silence or near-silence right before a big moment (the "lift")
  dropSilence: {
    trigger: ['buildup→drop', 'breakdown→chorus'],
    duration: 1, // 1 beat of silence
    generate() {
      // Remove all elements for the last beat
      return { type: 'silence', beats: 1 };
    },
  },

  // A reverse cymbal / noise sweep building into the next section
  riser: {
    trigger: ['verse→chorus', 'buildup→drop'],
    duration: 4, // Full bar of rising noise
    generate(barSamples) {
      // White noise with ascending filter sweep
      // Implemented as audio buffer with envelope
      const buffer = new Float32Array(barSamples);
      for (let i = 0; i < barSamples; i++) {
        const progress = i / barSamples;
        const noiseVal = (Math.random() * 2 - 1);
        // Exponential volume ramp
        const amplitude = Math.pow(progress, 2) * 0.4;
        buffer[i] = noiseVal * amplitude;
      }
      // Apply ascending high-pass filter (remove lows first, add them in)
      return buffer; // Would be filtered in actual implementation
    },
  },

  // A filter sweep on the existing mix (everything gets brighter/darker)
  filterSweep: {
    trigger: ['intro→verse', 'chorus→verse', 'breakdown→buildup'],
    duration: 4, // 1 bar
    type: 'modifier', // Modifies existing audio rather than adding new
    generate(direction = 'opening') {
      // Returns a filter cutoff curve that the mixer applies to all tracks
      // 'opening': low→high (things get brighter)
      // 'closing': high→low (things get muffled)
      return {
        type: 'filterSweep',
        direction,
        startCutoff: direction === 'opening' ? 400 : 8000,
        endCutoff: direction === 'opening' ? 8000 : 400,
      };
    },
  },
};

// ─── Section Variation ───────────────────────────────────

/**
 * When a section repeats (Verse 1, Verse 2), it should NOT be identical.
 * This system tracks what's happened and adds elements.
 *
 * Principle: each repetition adds or changes one thing.
 */
const SECTION_VARIATIONS = {
  verse: [
    // First occurrence: as composed
    { drumFills: false, extraHihat: false, counterMelody: false, bassVariation: false },
    // Second verse: add open hi-hats, busier bass
    { drumFills: true, extraHihat: true, counterMelody: false, bassVariation: true },
    // Third verse (if exists): add counter-melody
    { drumFills: true, extraHihat: true, counterMelody: true, bassVariation: true },
  ],
  chorus: [
    // First chorus: as composed
    { doubleTrack: false, widePan: false, octaveUp: false },
    // Second chorus: wider stereo, doubled melody
    { doubleTrack: true, widePan: true, octaveUp: false },
    // Final chorus: everything + melody octave up
    { doubleTrack: true, widePan: true, octaveUp: true },
  ],
};

// ─── Drum Pattern Variation ──────────────────────────────

/**
 * Fills at bar 4 and bar 8 of every section.
 * Opens up hi-hats at phrase boundaries.
 * Adds ghost notes as intensity rises.
 */
function variateDrumPattern(basePattern, barInSection, totalBars, energy) {
  const pattern = { ...basePattern };

  // Bar 4 and 8: mini-fill (extra snare on beat 4)
  if ((barInSection + 1) % 4 === 0) {
    pattern.snare = [...pattern.snare];
    // Add hits on the last 4 16th notes
    pattern.snare[12] = Math.max(pattern.snare[12], 0.5);
    pattern.snare[13] = Math.max(pattern.snare[13], 0.7);
    pattern.snare[14] = Math.max(pattern.snare[14], 0.85);
    pattern.snare[15] = Math.max(pattern.snare[15], 1.0);
  }

  // Last bar of section: big fill
  if (barInSection === totalBars - 1) {
    pattern.snare = [0.5, 0, 0.5, 0, 0.7, 0, 0.7, 0, 0.85, 0.85, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0];
    // Pull back the hi-hat to make room
    pattern.hihat = pattern.hihat.map(v => v * 0.3);
  }

  // As energy increases, open hi-hats on beats 2 and 4
  if (energy > 0.6 && pattern.hihat) {
    pattern.openHihat = new Array(16).fill(0);
    pattern.openHihat[4] = 0.5 * energy;
    pattern.openHihat[12] = 0.5 * energy;
  }

  // High energy: ghost notes on kick
  if (energy > 0.7 && pattern.kick) {
    pattern.kick = [...pattern.kick];
    // Add ghost kick before main beats
    for (let i = 0; i < 16; i++) {
      if (pattern.kick[i] === 0 && pattern.kick[(i+1) % 16] === 1) {
        pattern.kick[i] = 0.3 * energy;
      }
    }
  }

  return pattern;
}
```

### Module 4: Generator Enhancements — Warmth from Math

```javascript
// ─── Velocity-to-Timbre Mapping ──────────────────────────

/**
 * When a note is played harder, it should be BRIGHTER, not just louder.
 * This mimics real instruments where more energy excites more overtones.
 *
 * Applied in generateSynth() and generatePad().
 */
function velocityToFilterCutoff(baseCutoff, velocity) {
  // velocity 0.0 → baseCutoff * 0.5 (muffled)
  // velocity 0.5 → baseCutoff (normal)
  // velocity 1.0 → baseCutoff * 2.0 (bright)
  return baseCutoff * (0.5 + velocity * 1.5);
}

// ─── Attack Noise Transient ──────────────────────────────

/**
 * Adding a tiny burst of filtered noise to the attack of any synth
 * simulates the physical "onset" of real instruments:
 * - Piano: hammer noise
 * - Guitar: pick attack
 * - Brass: breath noise
 * - Strings: bow scratch
 *
 * Duration: 5-30ms (barely audible, but the brain notices)
 * Filtered to match the instrument's frequency range.
 */
function addAttackNoise(buffer, opts = {}) {
  const {
    duration = 0.015,      // 15ms default
    intensity = 0.3,       // Relative to signal level
    filterCutoff = 4000,   // Hz - higher = brighter attack
    type = 'noise',        // 'noise' or 'click' (very short transient)
  } = opts;

  const noiseSamples = Math.floor(duration * SAMPLE_RATE);

  for (let i = 0; i < noiseSamples && i < buffer.length; i++) {
    const envelope = 1 - (i / noiseSamples); // Fast decay
    const noiseVal = (Math.random() * 2 - 1) * intensity * envelope;
    buffer[i] += noiseVal;
  }

  // Would apply high-pass filter to noise in actual implementation
  return buffer;
}

// ─── Portamento / Glide ──────────────────────────────────

/**
 * Smooth pitch transition between notes.
 * Even 10-20ms of glide adds enormous expressiveness.
 *
 * Applied when two melody notes are adjacent in time
 * and the interval is a step (1-2 scale degrees).
 */
function applyPortamento(buffer, fromFreq, toFreq, glideDuration = 0.02) {
  const glideSamples = Math.floor(glideDuration * SAMPLE_RATE);

  for (let i = 0; i < glideSamples && i < buffer.length; i++) {
    const progress = i / glideSamples;
    // Exponential interpolation (sounds more natural than linear)
    const freq = fromFreq * Math.pow(toFreq / fromFreq, progress);
    // Would need to regenerate the oscillator at this frequency
    // In practice, apply as a pitch multiplier to the existing buffer
  }

  return buffer;
}

// ─── Dual-Oscillator Synth Lead ──────────────────────────

/**
 * A single oscillator sounds thin and "computery."
 * Two oscillators with slight detuning and different waveforms
 * creates immediate richness.
 *
 * Enhancement to generateSynth():
 */
function generateRichSynth(note, opts = {}) {
  const {
    duration = 0.5,
    gain = 0.5,
    osc1Waveform = 'sawtooth',
    osc2Waveform = 'square',
    osc2Detune = 5,         // cents
    osc2Mix = 0.3,          // blend: 0 = osc1 only, 1 = osc2 only
    filterCutoff = 3000,
    velocity = 0.8,
    // ... existing ADSR params
  } = opts;

  const samples = durationToSamples(duration);
  const freq = noteToFreq(note);
  const detuneRatio = Math.pow(2, osc2Detune / 1200);
  const buffer = new Float32Array(samples);

  // Dynamic filter based on velocity
  const dynamicCutoff = velocityToFilterCutoff(filterCutoff, velocity);

  for (let i = 0; i < samples; i++) {
    const t = i / SAMPLE_RATE;
    const phase1 = TWO_PI * freq * t;
    const phase2 = TWO_PI * freq * detuneRatio * t;

    const osc1 = OSCILLATORS[osc1Waveform](phase1);
    const osc2 = OSCILLATORS[osc2Waveform](phase2);

    const mixed = osc1 * (1 - osc2Mix) + osc2 * osc2Mix;
    const env = adsr(i, samples, /* ADSR params */);

    buffer[i] = mixed * env * gain;
  }

  // Apply velocity-sensitive filter
  const filtered = svFilterModulated(buffer,
    (i) => dynamicCutoff * adsr(i, samples, 0.01, 0.2, 0.6, 0.1),
    2, 'lowpass'
  );

  // Add attack transient
  addAttackNoise(filtered, {
    intensity: 0.15 * velocity,
    duration: 0.01 + velocity * 0.01,
  });

  return filtered;
}

// ─── Amplitude Micro-Variation ───────────────────────────

/**
 * Static sustain level sounds mechanical.
 * Adding slow, subtle amplitude variation simulates the natural
 * inconsistencies of human performance and acoustic resonance.
 */
function addAmplitudeBreathing(buffer, rate = 1.5, depth = 0.05) {
  for (let i = 0; i < buffer.length; i++) {
    const t = i / SAMPLE_RATE;
    const modulation = 1 + Math.sin(TWO_PI * rate * t) * depth;
    buffer[i] *= modulation;
  }
  return buffer;
}
```

---

## Part 4: Implementation Priority & Roadmap

### Phase 1: Arrangement Dynamics (Highest impact, lowest risk)
**Files:** `composition/arranger.js` (new), modify `composer.js`

1. Implement `generateEnergyCurve()` — smooth energy values per bar
2. Implement `resolveTrackActivation()` — energy-driven track enter/exit
3. Add drum pattern variation — fills at bar 4/8, last-bar fill
4. Add section variation tracking — Verse 2 ≠ Verse 1
5. Add basic transitions — drum fills and 1-beat silence before drops
6. Wire into `Composer.compose()` — replace static intensity with energy curve

**Expected impact:** Songs will feel like they have a *journey*. Instruments will enter gradually, sections will build, and transitions will have drama. This alone will be transformative.

### Phase 2: Motif-Based Melody (Highest emotional impact)
**Files:** `composition/motif-melody.js` (new), modify `composer.js`

1. Implement `generateSeedMotif()` — genre-aware seed generation
2. Implement motif development functions (transpose, invert, fragment, extend, rhythmDisplace)
3. Implement phrase templates (question-answer, build-to-climax, sequence)
4. Add climax system — guaranteed peak moment per section
5. Add breathing system — deliberate rests after climax and at phrase boundaries
6. Add section register mapping — verse lower, chorus higher
7. Add variable note durations — long notes at climax, short notes in runs
8. Wire into `Composer.generateMelodySection()` as new mode alongside Markov

**Expected impact:** Melodies will be memorable, structured, and have emotional arc. They'll breathe naturally and have a clear peak moment.

### Phase 3: Emotional Harmony (Color and sophistication)
**Files:** `composition/emotional-chords.js` (new), modify `music-theory.js`, `composer.js`

1. Add chord extensions (9ths, 11ths, 13ths) to `CHORD_TYPES`
2. Implement per-section progression selection
3. Add borrowed chord / modal mixture system
4. Add secondary dominant function
5. Implement harmonic rhythm variation (chords per bar)
6. Add sus chord resolution patterns
7. Wire into `Composer.compose()` — use section-specific progressions

**Expected impact:** Harmonic variety within a song. The verse will *sound different* from the chorus harmonically. Borrowed chords will add goosebump moments.

### Phase 4: Sound Warmth (Polish and realism)
**Files:** modify `generator.js`

1. Add `velocityToFilterCutoff()` — harder = brighter
2. Add `addAttackNoise()` — physical onset simulation
3. Implement dual-oscillator synth lead
4. Add `addAmplitudeBreathing()` — subtle LFO on sustain
5. Add portamento/glide between stepwise melody notes
6. Genre-specific kick variations (rock beater, hip-hop sub, trap punch)

**Expected impact:** The synth sounds will go from "computer" to "instrument." Subtle but cumulative — everything sounds warmer, more alive, more *present*.

---

## Part 5: Testing Strategy

Each module can be tested independently:

1. **Arrangement:** Compose a song, inspect the energy curve. Verify tracks enter/exit at expected energy thresholds. Listen for transitions between sections.

2. **Melody:** Generate isolated melodies, verify motif repetition occurs, verify climax is in the upper 1/3 of the register and near 2/3 through the phrase. Verify breathing gaps exist.

3. **Harmony:** Generate progression sets, verify verse ≠ chorus. Verify borrowed chords resolve correctly. Verify harmonic rhythm varies.

4. **Sound:** Generate individual synth notes at different velocities, verify filter cutoff increases. Verify attack noise is present in first 15ms. Compare A/B with and without enhancements.

### Integration test
The ultimate test: Generate the same song in the same key/BPM/genre with and without the Passion Engine, and listen to both. The enhanced version should feel like it was composed by someone who *cares about the music*, not just someone who knows the rules.

---

## Appendix: Musical Reference Patterns

### Progressions worth encoding (with emotional annotations)

```
// The "Axis of Awesome" — works because vi provides bittersweet contrast
I → V → vi → IV

// The "Andalusian cadence" — flamenco passion, descending bass line
i → VII → VI → V

// The "Canon in D" — ascending bass, overlapping resolution
I → V → vi → iii → IV → I → IV → V

// The "Deceptive cadence" — V resolves to vi instead of I.
// The listener expects home and gets heartbreak instead.
... → V → vi (instead of expected I)

// The "Plagal cadence" — IV → I. Gentler than V→I. The "Amen" cadence.
// Use at song endings for a sense of peace rather than triumph.
... → IV → I

// The "Neapolitan" — ♭II chord. Incredibly dramatic.
// In C major: D♭ major → G → C
// Use sparingly — once per song, in the bridge, for maximum impact.
♭II → V → I

// The "Picardy third" — ending a minor-key song on a MAJOR I chord.
// After minutes of minor, the final major chord is pure catharsis.
// i → iv → V → I (major!)
```

### Melody contour patterns worth encoding

```
// The "Yearning Arch" — most universally emotional
// Start mid, reach up to peak at 60-70% through, descend to resolve
// Almost all Disney ballads use this shape

// The "Descending Phrase" — feels like sighing, resignation, acceptance
// Think "Yesterday" by The Beatles — almost entirely descending

// The "Ascending Launch" — energy, hope, excitement
// Think "Don't Stop Believin'" — the verse climbs and climbs

// The "Pendulum" — oscillates between two registers
// Creates restlessness, anticipation, works great for verses
// before a chorus that breaks the pattern

// The "Call and Response" — short up-phrase, short down-phrase
// Creates conversation, dialogue, jazz and blues love this
```
