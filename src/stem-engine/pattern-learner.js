/**
 * Pattern learner — analyzes a set of stems from the same song
 * to learn arrangement structure and instrument co-occurrence.
 * Pure JavaScript, zero dependencies.
 */

import { detectBpm } from '../analysis/bpm-detector.js';
import { detectKey } from '../analysis/key-detector.js';
import { rms } from '../analysis/audio-features.js';

/**
 * Analyze the arrangement of a multi-stem song.
 * @param {{ name: string, audio: Float32Array, type?: string }[]} stems
 * @param {number} sampleRate
 * @returns {{ bpm: number, key: string, totalBars: number, sections: object[], instrumentPairs: object, timeline: object[] }}
 */
export function analyzeArrangement(stems, sampleRate) {
  if (stems.length === 0) {
    return { bpm: 0, key: 'C', totalBars: 0, sections: [], instrumentPairs: {}, timeline: [] };
  }

  // Step 1: Detect BPM from the most rhythmic stem
  const rhythmStem = stems.find(s => s.type === 'drums') ||
                     stems.find(s => s.type === 'bass') ||
                     stems[0];

  const bpmResult = detectBpm(rhythmStem.audio, sampleRate);
  const bpm = bpmResult.bpm || 120;

  // Step 2: Detect key from the most pitched stem
  const pitchedStem = stems.find(s => s.type === 'vocals' || s.type === 'other') ||
                      stems.find(s => s.type === 'bass') ||
                      stems[0];

  const keyResult = detectKey(pitchedStem.audio, sampleRate);
  const key = keyResult.key || 'C';

  // Step 3: Compute bar duration and total bars
  const barDurationSec = (60 / bpm) * 4; // 4/4 time
  const barDurationSamples = Math.floor(barDurationSec * sampleRate);
  const maxLength = Math.max(...stems.map(s => s.audio.length));
  const totalBars = Math.ceil(maxLength / barDurationSamples);

  // Step 4: Build energy timeline — RMS per bar per stem
  const timeline = [];
  const activityThreshold = 0.01; // RMS below this = inactive

  for (let bar = 0; bar < totalBars; bar++) {
    const start = bar * barDurationSamples;
    const end = Math.min(start + barDurationSamples, maxLength);
    const barEntry = { bar, active: {}, energy: {} };

    for (const stem of stems) {
      const segment = stem.audio.slice(start, Math.min(end, stem.audio.length));
      const energy = segment.length > 0 ? rms(segment) : 0;
      barEntry.energy[stem.name] = Math.round(energy * 1000) / 1000;
      barEntry.active[stem.name] = energy > activityThreshold;
    }

    timeline.push(barEntry);
  }

  // Step 5: Detect sections — find bars where activity pattern changes
  const sections = detectSections(timeline, stems, totalBars);

  // Step 6: Compute instrument co-occurrence
  const instrumentPairs = computeCoOccurrence(timeline, stems);

  return {
    bpm,
    key,
    totalBars,
    sections,
    instrumentPairs,
    timeline,
  };
}

/**
 * Detect song sections based on activity pattern changes.
 */
function detectSections(timeline, stems, totalBars) {
  if (totalBars === 0) return [];

  const sections = [];
  let currentPattern = getActivityPattern(timeline[0], stems);
  let sectionStart = 0;

  for (let bar = 1; bar < totalBars; bar++) {
    const pattern = getActivityPattern(timeline[bar], stems);
    if (pattern !== currentPattern) {
      sections.push({
        startBar: sectionStart,
        endBar: bar,
        activeStems: getActiveStems(timeline[sectionStart], stems),
        activityPattern: currentPattern,
      });
      sectionStart = bar;
      currentPattern = pattern;
    }
  }

  // Add final section
  sections.push({
    startBar: sectionStart,
    endBar: totalBars,
    activeStems: getActiveStems(timeline[sectionStart], stems),
    activityPattern: currentPattern,
  });

  // Label sections by position and activity
  labelSections(sections, stems);

  return sections;
}

/**
 * Create a string key representing which stems are active.
 */
function getActivityPattern(barEntry, stems) {
  return stems.map(s => barEntry.active[s.name] ? '1' : '0').join('');
}

/**
 * Get list of active stem names for a bar.
 */
function getActiveStems(barEntry, stems) {
  return stems.filter(s => barEntry.active[s.name]).map(s => s.name);
}

/**
 * Label sections with standard names based on activity and position.
 */
function labelSections(sections, stems) {
  if (sections.length === 0) return;

  // Count active stems per section to gauge intensity
  const maxStems = stems.length;
  for (const section of sections) {
    section.intensity = section.activeStems.length / maxStems;
  }

  // Find the section with maximum activity
  const maxIntensity = Math.max(...sections.map(s => s.intensity));

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    const isFirst = i === 0;
    const isLast = i === sections.length - 1;
    const relIntensity = maxIntensity > 0 ? section.intensity / maxIntensity : 0;

    if (isFirst && relIntensity < 0.5) {
      section.type = 'intro';
    } else if (isLast && relIntensity < 0.5) {
      section.type = 'outro';
    } else if (relIntensity >= 0.9) {
      section.type = 'chorus';
    } else if (relIntensity >= 0.5) {
      section.type = 'verse';
    } else if (relIntensity < 0.3) {
      section.type = 'breakdown';
    } else {
      section.type = 'bridge';
    }
  }
}

/**
 * Compute co-occurrence rates between all stem pairs.
 * Returns an object with "stemA+stemB" → frequency (0-1).
 */
function computeCoOccurrence(timeline, stems) {
  const pairs = {};

  for (let i = 0; i < stems.length; i++) {
    for (let j = i + 1; j < stems.length; j++) {
      const nameA = stems[i].name;
      const nameB = stems[j].name;
      let bothActive = 0;
      let eitherActive = 0;

      for (const bar of timeline) {
        const a = bar.active[nameA];
        const b = bar.active[nameB];
        if (a || b) eitherActive++;
        if (a && b) bothActive++;
      }

      const key = `${nameA}+${nameB}`;
      pairs[key] = eitherActive > 0
        ? Math.round((bothActive / eitherActive) * 100) / 100
        : 0;
    }
  }

  return pairs;
}
