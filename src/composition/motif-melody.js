/**
 * Motif-Based Melody Generator
 *
 * Creates emotionally compelling melodies through:
 * - Seed motif generation (3-6 notes with genre-specific character)
 * - Motif development (transpose, invert, fragment, extend, displace, sequence)
 * - Phrase templates (question-answer, call-response, build-climax, etc.)
 * - Climax system (peak note at ~2/3 through phrase)
 * - Breathing (deliberate rests after climax and phrase boundaries)
 * - Section register mapping (verse low, chorus high)
 * - Variable note durations (leaps held, steps fast)
 */

import { getScale, getChord, pick } from '../utils/music-theory.js';

// ─── Genre Configs ───────────────────────────────────────────

const GENRE_MOTIF_CONFIG = {
  pop:    { motifLength: [4, 5],  leapChance: 0.3, maxLeap: 4, durations: [2, 2, 4, 2, 4],    tensionNotes: true },
  edm:    { motifLength: [3, 4],  leapChance: 0.4, maxLeap: 5, durations: [1, 1, 2, 1, 2],    tensionNotes: true },
  hiphop: { motifLength: [4, 6],  leapChance: 0.35, maxLeap: 4, durations: [2, 1, 2, 4, 2],   tensionNotes: true },
  trap:   { motifLength: [3, 5],  leapChance: 0.35, maxLeap: 5, durations: [1, 2, 1, 2, 4],   tensionNotes: true },
  lofi:   { motifLength: [4, 5],  leapChance: 0.2, maxLeap: 3, durations: [4, 2, 4, 2, 4],    tensionNotes: false },
  rock:   { motifLength: [4, 5],  leapChance: 0.35, maxLeap: 5, durations: [2, 2, 2, 4, 2],   tensionNotes: true },
  house:  { motifLength: [3, 4],  leapChance: 0.3, maxLeap: 4, durations: [2, 2, 2, 1, 2],    tensionNotes: true },
  dnb:    { motifLength: [3, 5],  leapChance: 0.4, maxLeap: 5, durations: [1, 1, 2, 1, 2],    tensionNotes: true },
  jazz:   { motifLength: [4, 6],  leapChance: 0.3, maxLeap: 5, durations: [2, 4, 2, 2, 4],    tensionNotes: true },
};

// ─── Section Register Offsets ────────────────────────────────

/**
 * Register offset in scale degrees per section type.
 * Positive = higher register, negative = lower.
 */
const SECTION_REGISTER = {
  intro:     -3,
  verse:     -2,
  chorus:    3,
  bridge:    -1,
  buildup:   0,
  drop:      4,
  breakdown: -2,
  outro:     -3,
};

// ─── Seed Motif Generation ───────────────────────────────────

/**
 * Generate a seed motif: a short, memorable melodic fragment.
 *
 * Ensures:
 * - Starts on a chord tone
 * - Has at least one leap (interval >= 3 scale degrees)
 * - Resolves leaps by stepwise motion
 * - Has a tension note (non-chord tone) if genre allows
 *
 * @param {string[]} chordNotes - Notes in the current chord (e.g. ['C4', 'E4', 'G4'])
 * @param {string[]} scaleNotes - Full scale note array across octaves
 * @param {string} genre - Genre name
 * @returns {{ intervals: number[], rhythm: number[], length: number }}
 */
export function generateSeedMotif(chordNotes, scaleNotes, genre) {
  const config = GENRE_MOTIF_CONFIG[genre] || GENRE_MOTIF_CONFIG.pop;
  const length = config.motifLength[0] + Math.floor(Math.random() * (config.motifLength[1] - config.motifLength[0] + 1));

  const intervals = [];
  const rhythm = [];
  let hasLeap = false;
  let prevWasLeap = false;

  for (let i = 0; i < length; i++) {
    let interval;

    if (i === 0) {
      interval = 0; // Start on chord tone (will be offset to chord tone later)
    } else if (prevWasLeap) {
      // Resolve leap by stepwise motion in opposite direction
      const lastInterval = intervals[intervals.length - 1];
      interval = lastInterval > 0 ? pick([-1, -2]) : pick([1, 2]);
      prevWasLeap = false;
    } else if (!hasLeap && i >= length - 2) {
      // Force a leap if we haven't had one yet (near end)
      const leapSize = 3 + Math.floor(Math.random() * (config.maxLeap - 2));
      interval = Math.random() > 0.5 ? leapSize : -leapSize;
      hasLeap = true;
      prevWasLeap = true;
    } else if (Math.random() < config.leapChance) {
      // Random leap
      const leapSize = 3 + Math.floor(Math.random() * (config.maxLeap - 2));
      interval = Math.random() > 0.5 ? leapSize : -leapSize;
      hasLeap = true;
      prevWasLeap = true;
    } else {
      // Stepwise motion
      interval = pick([-2, -1, -1, 0, 1, 1, 2]);
    }

    intervals.push(interval);

    // Duration: leaps get longer notes, steps get shorter
    const isLeap = Math.abs(interval) >= 3;
    if (isLeap) {
      rhythm.push(pick([4, 6])); // Quarter or dotted quarter (in 16th notes)
    } else {
      rhythm.push(config.durations[i % config.durations.length]);
    }
  }

  return { intervals, rhythm, length };
}

// ─── Motif Development Functions ─────────────────────────────

/** Transpose all intervals by a fixed number of scale degrees. */
export function transposeMotif(motif, scaleDegrees) {
  return {
    ...motif,
    intervals: motif.intervals.map((iv, i) => i === 0 ? iv + scaleDegrees : iv),
  };
}

/** Invert intervals around the center (flip melodic contour). */
export function invertMotif(motif) {
  return {
    ...motif,
    intervals: motif.intervals.map(iv => -iv),
  };
}

/** Keep only the first `keepNotes` notes (fragment). */
export function fragmentMotif(motif, keepNotes = 3) {
  return {
    intervals: motif.intervals.slice(0, keepNotes),
    rhythm: motif.rhythm.slice(0, keepNotes),
    length: Math.min(keepNotes, motif.length),
  };
}

/** Extend motif with a resolving tail (stepwise descent). */
export function extendMotif(motif, extraNotes = 3) {
  const tail = [];
  const tailRhythm = [];
  for (let i = 0; i < extraNotes; i++) {
    tail.push(pick([-1, -2])); // Descending resolution
    tailRhythm.push(i === extraNotes - 1 ? 4 : 2); // Last note held
  }
  return {
    intervals: [...motif.intervals, ...tail],
    rhythm: [...motif.rhythm, ...tailRhythm],
    length: motif.length + extraNotes,
  };
}

/** Same pitches, displaced rhythm (syncopated). */
export function rhythmDisplaceMotif(motif, displacement = 1) {
  return {
    ...motif,
    rhythm: motif.rhythm.map(r => Math.max(1, r + (Math.random() > 0.5 ? displacement : -displacement))),
  };
}

/** Repeat motif starting one scale degree higher. */
export function sequenceMotif(motif, stepUp = 1) {
  const shifted = {
    intervals: [...motif.intervals],
    rhythm: [...motif.rhythm],
    length: motif.length,
  };
  shifted.intervals[0] = (shifted.intervals[0] || 0) + stepUp;
  return shifted;
}

// ─── Phrase Templates ────────────────────────────────────────

/**
 * Build a phrase from a seed motif using a template.
 * Returns an array of motif statements with rest gaps.
 *
 * Each statement: { motif, restAfter (in 16th notes) }
 */
const PHRASE_TEMPLATES = {
  /** State → rest → transpose up → rest */
  questionAnswer(seed) {
    return [
      { motif: seed, restAfter: 4 },
      { motif: transposeMotif(seed, 2), restAfter: 4 },
    ];
  },

  /** State → invert → state fragment → rest */
  callResponse(seed) {
    return [
      { motif: seed, restAfter: 2 },
      { motif: invertMotif(seed), restAfter: 2 },
      { motif: fragmentMotif(seed, 2), restAfter: 4 },
    ];
  },

  /** State → transpose+2 → transpose+4 → descend back */
  buildClimax(seed) {
    return [
      { motif: seed, restAfter: 0 },
      { motif: transposeMotif(seed, 2), restAfter: 0 },
      { motif: transposeMotif(seed, 4), restAfter: 2 },
      { motif: extendMotif(fragmentMotif(seed, 2), 3), restAfter: 4 },
    ];
  },

  /** State → rhythmDisplace → fragment → extend */
  developingVariation(seed) {
    return [
      { motif: seed, restAfter: 2 },
      { motif: rhythmDisplaceMotif(seed, 1), restAfter: 2 },
      { motif: fragmentMotif(seed, 3), restAfter: 2 },
      { motif: extendMotif(seed, 2), restAfter: 4 },
    ];
  },

  /** State → sequence+1 → sequence+2 → resolve down */
  sequence(seed) {
    return [
      { motif: seed, restAfter: 0 },
      { motif: sequenceMotif(seed, 1), restAfter: 0 },
      { motif: sequenceMotif(seed, 2), restAfter: 2 },
      { motif: transposeMotif(fragmentMotif(seed, 2), -2), restAfter: 4 },
    ];
  },
};

/**
 * Select a phrase template based on section name.
 */
function selectTemplate(sectionName) {
  const sectionTemplates = {
    chorus:    ['buildClimax', 'sequence'],
    drop:      ['buildClimax', 'sequence'],
    verse:     ['questionAnswer', 'callResponse', 'developingVariation'],
    bridge:    ['developingVariation', 'callResponse'],
    buildup:   ['sequence', 'buildClimax'],
    breakdown: ['questionAnswer', 'developingVariation'],
    intro:     ['questionAnswer', 'callResponse'],
    outro:     ['questionAnswer', 'developingVariation'],
  };
  const options = sectionTemplates[sectionName] || sectionTemplates.chorus;
  return PHRASE_TEMPLATES[pick(options)];
}

// ─── Climax System ───────────────────────────────────────────

/**
 * Apply climax: peak note at ~2/3 through the phrase.
 * Approached by ascending motion, followed by descent.
 *
 * @param {{ note: string, stepIndex: number, velocity: number, duration: number }[]} events
 * @param {string[]} scaleNotes - Full scale array
 */
function applyClimax(events, scaleNotes) {
  if (events.length < 6) return;

  const climaxIdx = Math.floor(events.length * 0.65);
  const event = events[climaxIdx];
  if (!event || !event.note) return;

  // Find the highest available note in the scale
  const currentIdx = scaleNotes.indexOf(event.note);
  if (currentIdx < 0) return;

  const peakIdx = Math.min(scaleNotes.length - 1, currentIdx + 4);
  events[climaxIdx].note = scaleNotes[peakIdx];
  events[climaxIdx].velocity = 1.0; // Max velocity at climax
  events[climaxIdx].duration = Math.max(events[climaxIdx].duration, 6); // Hold the peak

  // Approach: stepwise ascending for 3 notes before
  for (let i = 1; i <= 3 && climaxIdx - i >= 0; i++) {
    const approachIdx = peakIdx - i;
    if (approachIdx >= 0 && approachIdx < scaleNotes.length) {
      events[climaxIdx - i].note = scaleNotes[approachIdx];
      events[climaxIdx - i].velocity = Math.min(1.0, 0.7 + 0.1 * (3 - i));
    }
  }

  // Descent: stepwise falling for 3-4 notes after
  for (let i = 1; i <= 4 && climaxIdx + i < events.length; i++) {
    const descentIdx = peakIdx - i;
    if (descentIdx >= 0 && descentIdx < scaleNotes.length) {
      events[climaxIdx + i].note = scaleNotes[descentIdx];
      events[climaxIdx + i].velocity = Math.max(0.4, 0.8 - 0.1 * i);
    }
  }
}

// ─── Breathing System ────────────────────────────────────────

/**
 * Insert deliberate rests for breathing.
 * - After climax: 4-step rest
 * - At phrase boundaries: 2-step rest
 * - After runs of 6+ consecutive notes: 2-step rest
 */
export function insertBreathing(events) {
  const result = [];
  let consecutiveNotes = 0;
  let afterClimax = false;

  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    // Detect climax (max velocity point)
    if (event.velocity >= 0.95 && !afterClimax) {
      result.push(event);
      afterClimax = true;
      consecutiveNotes = 0;
      // Insert rest after climax note
      result.push({ note: null, stepIndex: event.stepIndex + event.duration, velocity: 0, duration: 4, isRest: true });
      continue;
    }

    if (afterClimax) {
      afterClimax = false;
    }

    if (event.note) {
      consecutiveNotes++;
      // After a long run, insert a breath
      if (consecutiveNotes >= 6) {
        result.push({ note: null, stepIndex: event.stepIndex, velocity: 0, duration: 2, isRest: true });
        consecutiveNotes = 0;
      }
    } else {
      consecutiveNotes = 0;
    }

    result.push(event);
  }

  return result;
}

// ─── Main Melody Generator ──────────────────────────────────

/**
 * Develop a seed motif differently based on section type.
 * Verse: keep it close to original (fragmented, subtle variation).
 * Chorus/Drop: bigger, more energy (transpose up, extend, build climax).
 * Bridge: inversion and rhythmic displacement for contrast.
 * Intro/Outro: simplified fragments.
 *
 * @param {Object} seed - The song's seed motif
 * @param {string} sectionName - Section type
 * @param {number} occurrence - Which occurrence of this section (1-indexed)
 * @returns {Object} Developed motif
 */
export function developMotifForSection(seed, sectionName, occurrence = 1) {
  switch (sectionName) {
    case 'chorus':
    case 'drop':
      // Chorus: transpose up for lift, extend for grandeur
      return extendMotif(transposeMotif(seed, 2 + (occurrence > 1 ? 1 : 0)), 2);
    case 'verse':
      // Verse: keep close to original; later verses get rhythmic variation
      return occurrence > 1 ? rhythmDisplaceMotif(seed, 1) : seed;
    case 'bridge':
      // Bridge: invert the contour for contrast
      return invertMotif(seed);
    case 'buildup':
      // Buildup: fragment + sequence upward
      return sequenceMotif(fragmentMotif(seed, 3), 2);
    case 'breakdown':
      // Breakdown: stripped-back fragment
      return fragmentMotif(seed, 3);
    case 'intro':
    case 'outro':
      // Bookends: gentle fragment
      return fragmentMotif(seed, Math.min(seed.length, 4));
    default:
      return seed;
  }
}

/**
 * Generate a complete motif-based melody for a section.
 *
 * @param {Object} opts
 * @param {string} opts.key - Musical key
 * @param {string} opts.scaleName - Scale type
 * @param {Array} opts.progression - Chord progression
 * @param {number} opts.bars - Number of bars
 * @param {string} opts.genre - Genre name
 * @param {string} opts.sectionName - Section type
 * @param {Object} opts.variation - Section variation params
 * @param {Object} [opts.seedMotif] - Pre-generated seed motif for persistence across sections
 * @param {number} [opts.occurrence] - Which occurrence of this section type (1-indexed)
 * @returns {{ note: string|null, velocity: number, stepIndex: number, duration: number }[]}
 */
export function generateMotifMelody(opts) {
  const {
    key,
    scaleName = 'major',
    progression,
    bars,
    genre = 'pop',
    sectionName = 'chorus',
    variation = {},
    seedMotif = null,
    occurrence = 1,
  } = opts;

  // Build full scale across octaves
  const baseScale = getScale(key, scaleName);
  const scaleNotes = [];
  for (let oct = 3; oct <= 6; oct++) {
    for (const note of baseScale) {
      scaleNotes.push(`${note}${oct}`);
    }
  }

  // Find center index based on section register
  const registerOffset = SECTION_REGISTER[sectionName] || 0;
  const baseCenter = Math.floor(scaleNotes.length / 2);
  const center = Math.max(4, Math.min(scaleNotes.length - 5, baseCenter + registerOffset));

  // Use provided seed motif (for persistence) or generate a new one
  const chordNotes = progression[0]?.notes || getChord(key, 'major', 4);
  const baseSeed = seedMotif || generateSeedMotif(chordNotes, scaleNotes, genre);

  // Develop the motif differently per section type
  const seed = seedMotif ? developMotifForSection(baseSeed, sectionName, occurrence) : baseSeed;

  // Snap starting position to nearest chord tone for stronger harmonic grounding
  // Search ±2 so register offset still dominates the section's pitch range
  const chordRootNames = chordNotes.map(n => n.replace(/\d$/, ''));
  let startDegree = center;
  let bestDist = Infinity;
  for (let i = Math.max(0, center - 2); i <= Math.min(scaleNotes.length - 1, center + 2); i++) {
    const noteName = scaleNotes[i].replace(/\d$/, '');
    if (chordRootNames.includes(noteName)) {
      const dist = Math.abs(i - center);
      if (dist < bestDist) {
        bestDist = dist;
        startDegree = i;
      }
    }
  }

  // Select phrase template
  const templateFn = selectTemplate(sectionName);
  const phraseStatements = templateFn(seed);

  // Build melody events from phrase template
  const totalSteps = bars * 16;
  const events = [];
  let stepCursor = 0;
  let currentDegree = startDegree;
  let phraseRepeat = 0;

  while (stepCursor < totalSteps) {
    // For each phrase statement
    for (const statement of phraseStatements) {
      if (stepCursor >= totalSteps) break;

      const { motif, restAfter } = statement;

      // Realize motif intervals into absolute scale degrees
      for (let i = 0; i < motif.intervals.length; i++) {
        if (stepCursor >= totalSteps) break;

        currentDegree += motif.intervals[i];
        currentDegree = Math.max(0, Math.min(scaleNotes.length - 1, currentDegree));

        const duration = motif.rhythm[i] || 2;

        // Velocity: strong beats louder, also based on position in motif
        const beatPos = stepCursor % 16;
        let velocity = 0.6 + Math.random() * 0.2;
        if (beatPos === 0) velocity = Math.min(1.0, velocity + 0.2);
        else if (beatPos % 4 === 0) velocity = Math.min(1.0, velocity + 0.1);

        events.push({
          note: scaleNotes[currentDegree],
          stepIndex: stepCursor,
          velocity,
          duration,
        });

        stepCursor += duration;
      }

      // Rest between statements
      stepCursor += restAfter;
    }

    // Slight variation on repeat: transpose the starting degree
    phraseRepeat++;
    if (phraseRepeat > 0) {
      currentDegree = center + pick([-1, 0, 1, 2]);
    }

    // Add breathing gap between phrase repetitions
    stepCursor += 4;
  }

  // Apply climax to choruses and drops
  if (sectionName === 'chorus' || sectionName === 'drop') {
    applyClimax(events, scaleNotes);
  }

  // Insert breathing rests
  const withBreathing = insertBreathing(events);

  // Apply octave-up for final chorus variation
  if (variation.octaveUpMelody) {
    for (const event of withBreathing) {
      if (event.note) {
        const idx = scaleNotes.indexOf(event.note);
        if (idx >= 0) {
          const octaveUp = idx + baseScale.length;
          if (octaveUp < scaleNotes.length) {
            event.note = scaleNotes[octaveUp];
          }
        }
      }
    }
  }

  // Filter to only events within the section range
  return withBreathing.filter(e => e.stepIndex < totalSteps);
}

export { GENRE_MOTIF_CONFIG, SECTION_REGISTER, PHRASE_TEMPLATES };
