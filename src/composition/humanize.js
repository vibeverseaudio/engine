/**
 * Humanization Engine
 *
 * Makes programmatic music feel more natural and human by adding:
 * - Velocity variation (dynamic range)
 * - Swing timing (groove)
 * - Micro-timing offsets (subtle push/pull)
 * - Ghost notes
 * - Accent patterns
 *
 * All parameters are configurable per-track and per-genre.
 */

/**
 * Humanization presets per genre.
 */
const HUMANIZE_PRESETS = {
  lofi: {
    swing: 0.15,           // Moderate swing
    velocityVariation: 0.2, // Wide dynamics
    timingJitter: 0.012,    // Loose timing (in fraction of step)
    ghostNoteChance: 0.15,  // Frequent ghost notes
    accentStrength: 0.3,    // Soft accents
    driftAmount: 0.005,     // Slight tempo drift
  },
  hiphop: {
    swing: 0.2,
    velocityVariation: 0.25,
    timingJitter: 0.015,
    ghostNoteChance: 0.2,
    accentStrength: 0.35,
    driftAmount: 0.003,
  },
  edm: {
    swing: 0.0,             // No swing - straight time
    velocityVariation: 0.08, // Tight dynamics
    timingJitter: 0.003,     // Very tight timing
    ghostNoteChance: 0.05,
    accentStrength: 0.4,
    driftAmount: 0.0,
  },
  house: {
    swing: 0.08,
    velocityVariation: 0.1,
    timingJitter: 0.005,
    ghostNoteChance: 0.08,
    accentStrength: 0.35,
    driftAmount: 0.001,
  },
  pop: {
    swing: 0.05,
    velocityVariation: 0.15,
    timingJitter: 0.008,
    ghostNoteChance: 0.1,
    accentStrength: 0.3,
    driftAmount: 0.002,
  },
  rock: {
    swing: 0.03,
    velocityVariation: 0.2,
    timingJitter: 0.01,
    ghostNoteChance: 0.08,
    accentStrength: 0.4,
    driftAmount: 0.004,
  },
  jazz: {
    swing: 0.25,
    velocityVariation: 0.3,
    timingJitter: 0.02,
    ghostNoteChance: 0.25,
    accentStrength: 0.25,
    driftAmount: 0.008,
  },
  trap: {
    swing: 0.1,
    velocityVariation: 0.15,
    timingJitter: 0.006,
    ghostNoteChance: 0.12,
    accentStrength: 0.4,
    driftAmount: 0.001,
  },
};

/**
 * Accent patterns (which beats get emphasis).
 * Array of 16 values (one per 16th note in a bar).
 * Higher = more accent.
 */
const ACCENT_PATTERNS = {
  standard: [
    1.0, 0.3, 0.5, 0.3,  // Beat 1
    0.8, 0.3, 0.5, 0.3,  // Beat 2
    0.9, 0.3, 0.5, 0.3,  // Beat 3
    0.7, 0.3, 0.5, 0.3,  // Beat 4
  ],
  backbeat: [
    0.7, 0.3, 0.5, 0.3,  // Beat 1
    1.0, 0.3, 0.5, 0.3,  // Beat 2 (accent)
    0.7, 0.3, 0.5, 0.3,  // Beat 3
    1.0, 0.3, 0.5, 0.3,  // Beat 4 (accent)
  ],
  offbeat: [
    0.5, 0.3, 0.8, 0.3,
    0.5, 0.3, 0.8, 0.3,
    0.5, 0.3, 0.8, 0.3,
    0.5, 0.3, 0.8, 0.3,
  ],
  clave: [
    1.0, 0.0, 0.0, 0.8,
    0.0, 0.0, 0.9, 0.0,
    0.0, 0.0, 0.8, 0.0,
    0.9, 0.0, 0.0, 0.0,
  ],
};

/**
 * Apply swing to a sequence of step timings.
 * Swing delays every other 8th note by the swing amount.
 *
 * @param {number} stepIndex - Current step index (0-based, in 16th notes)
 * @param {number} stepDuration - Duration of one step in samples
 * @param {number} swingAmount - 0.0 (straight) to 0.5 (full triplet swing)
 * @returns {number} Timing offset in samples
 */
export function applySwing(stepIndex, stepDuration, swingAmount) {
  if (swingAmount === 0) return 0;

  // Swing applies to every other 8th note
  // In 16th-note terms, that's positions 2, 6, 10, 14 (the "e" of each beat)
  const posInBeat = stepIndex % 4;
  if (posInBeat === 1 || posInBeat === 3) {
    // These are the swung positions
    return Math.floor(stepDuration * swingAmount);
  }
  return 0;
}

/**
 * Generate a micro-timing offset for a note.
 * Uses Gaussian-like distribution for natural feel.
 *
 * @param {number} stepDuration - Duration of one step in samples
 * @param {number} jitter - Maximum jitter as fraction of step (0.0-0.05)
 * @returns {number} Timing offset in samples (can be negative for "ahead of beat")
 */
export function microTimingOffset(stepDuration, jitter) {
  if (jitter === 0) return 0;

  // Box-Muller transform for roughly Gaussian distribution
  const u1 = Math.random();
  const u2 = Math.random();
  const gaussian = Math.sqrt(-2 * Math.log(u1 || 0.0001)) * Math.cos(2 * Math.PI * u2);

  // Clamp to +/- 3 standard deviations
  const clamped = Math.max(-3, Math.min(3, gaussian));

  return Math.floor(clamped * stepDuration * jitter);
}

/**
 * Apply velocity humanization to a hit.
 *
 * @param {number} baseVelocity - Original velocity (0.0-1.0)
 * @param {number} stepIndex - Step position in bar (0-15)
 * @param {Object} opts
 * @param {number} opts.variation - Velocity variation amount (0.0-0.5)
 * @param {number} opts.accentStrength - How much accents affect velocity
 * @param {string} opts.accentPattern - Which accent pattern to use
 * @returns {number} Humanized velocity (0.0-1.0)
 */
export function humanizeVelocity(baseVelocity, stepIndex, opts = {}) {
  const {
    variation = 0.15,
    accentStrength = 0.3,
    accentPattern = 'standard',
  } = opts;

  const pattern = ACCENT_PATTERNS[accentPattern] || ACCENT_PATTERNS.standard;
  const patternStep = stepIndex % 16;
  const accent = pattern[patternStep];

  // Apply accent
  let velocity = baseVelocity * (1 - accentStrength) + baseVelocity * accent * accentStrength;

  // Apply random variation
  const randomOffset = (Math.random() - 0.5) * 2 * variation;
  velocity += randomOffset;

  // Clamp
  return Math.max(0.05, Math.min(1.0, velocity));
}

/**
 * Apply tempo drift - subtle BPM variation over time.
 * Simulates a human's natural inability to keep perfectly steady time.
 *
 * @param {number} stepIndex - Global step position
 * @param {number} stepDuration - Base step duration in samples
 * @param {number} driftAmount - Amount of drift (0.0-0.02)
 * @returns {number} Modified step duration in samples
 */
export function tempoDrift(stepIndex, stepDuration, driftAmount) {
  if (driftAmount === 0) return stepDuration;

  // Slow sinusoidal drift + small random walk
  const slowDrift = Math.sin(stepIndex * 0.05) * driftAmount;
  const randomWalk = (Math.random() - 0.5) * driftAmount * 0.5;

  return Math.floor(stepDuration * (1 + slowDrift + randomWalk));
}

/**
 * Decide whether to insert a ghost note at this step.
 *
 * @param {number} stepIndex - Step position
 * @param {number} ghostChance - Probability (0.0-0.5)
 * @param {boolean} isOccupied - Whether this step already has a hit
 * @returns {{ isGhost: boolean, velocity: number }}
 */
export function shouldGhostNote(stepIndex, ghostChance, isOccupied) {
  if (isOccupied || ghostChance === 0) return { isGhost: false, velocity: 0 };

  // Ghost notes more likely on upbeats (positions 1, 3, 5, 7...)
  const isUpbeat = stepIndex % 2 === 1;
  const adjustedChance = isUpbeat ? ghostChance * 1.5 : ghostChance * 0.5;

  if (Math.random() < adjustedChance) {
    return {
      isGhost: true,
      velocity: 0.15 + Math.random() * 0.2, // Very quiet
    };
  }

  return { isGhost: false, velocity: 0 };
}

/**
 * Full humanization pipeline for a 16-step drum pattern.
 *
 * Takes a pattern array (values 0-1) and returns humanized events
 * with adjusted timing and velocity.
 *
 * @param {number[]} pattern - 16-step pattern (0 = rest, 0-1 = hit velocity)
 * @param {number} stepDurationSamples - Duration of one 16th note in samples
 * @param {string} genre - Genre preset name
 * @param {Object} overrides - Override preset values
 * @returns {Array<{offset: number, velocity: number, isGhost: boolean}>}
 */
export function humanizePattern(pattern, stepDurationSamples, genre = 'pop', overrides = {}) {
  const preset = { ...(HUMANIZE_PRESETS[genre] || HUMANIZE_PRESETS.pop), ...overrides };
  const events = [];

  for (let step = 0; step < pattern.length; step++) {
    const baseVelocity = pattern[step];
    const isHit = baseVelocity > 0;

    // Check for ghost note insertion
    const ghost = shouldGhostNote(step, preset.ghostNoteChance, isHit);

    if (isHit || ghost.isGhost) {
      // Calculate timing
      const swingOffset = applySwing(step, stepDurationSamples, preset.swing);
      const timingOffset = microTimingOffset(stepDurationSamples, preset.timingJitter);
      const driftedDuration = tempoDrift(step, stepDurationSamples, preset.driftAmount);

      const baseOffset = step * driftedDuration;
      const totalOffset = baseOffset + swingOffset + timingOffset;

      // Calculate velocity
      const velocity = ghost.isGhost
        ? ghost.velocity
        : humanizeVelocity(baseVelocity, step, {
            variation: preset.velocityVariation,
            accentStrength: preset.accentStrength,
          });

      events.push({
        step,
        offset: Math.max(0, totalOffset),
        velocity,
        isGhost: ghost.isGhost,
      });
    }
  }

  return events;
}

export { HUMANIZE_PRESETS, ACCENT_PATTERNS };
