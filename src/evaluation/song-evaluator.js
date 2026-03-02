/**
 * Song Evaluation System
 *
 * Automated quality checks for generated compositions:
 * - Structure: energy curves, duration, section contrast
 * - Audio: clipping, silence, dynamic range
 * - Melody: register usage, breathing ratio, note density
 * - Arrangement: track density vs energy, transitions, section variety
 *
 * Each check returns { level: 'pass'|'warn'|'error', msg: string }
 */

const SAMPLE_RATE = 44100;

// ─── Structure Evaluation ───────────────────────────────────

/**
 * Evaluate structural correctness of the arrangement.
 * @param {Object} arrangement - Composer output
 * @returns {{ level: string, msg: string }[]}
 */
export function evaluateStructure(arrangement) {
  const checks = [];
  const sections = arrangement.sections || [];

  // 1. Duration sanity
  const totalDuration = arrangement.totalDuration || 0;
  if (totalDuration < 30) {
    checks.push({ level: 'error', msg: `Song too short: ${totalDuration.toFixed(1)}s (minimum 30s)` });
  } else if (totalDuration > 300) {
    checks.push({ level: 'warn', msg: `Song very long: ${totalDuration.toFixed(1)}s (over 5 minutes)` });
  } else {
    checks.push({ level: 'pass', msg: `Duration: ${totalDuration.toFixed(1)}s` });
  }

  // 2. Section count
  if (sections.length < 3) {
    checks.push({ level: 'warn', msg: `Only ${sections.length} sections (expected 4+)` });
  } else {
    checks.push({ level: 'pass', msg: `${sections.length} sections` });
  }

  // 3. Energy contrast: chorus/drop should be higher intensity than verse
  const verses = sections.filter(s => s.name === 'verse');
  const choruses = sections.filter(s => s.name === 'chorus' || s.name === 'drop');
  if (verses.length && choruses.length) {
    const avgVerse = verses.reduce((sum, v) => sum + v.intensity, 0) / verses.length;
    const avgChorus = choruses.reduce((sum, c) => sum + c.intensity, 0) / choruses.length;
    if (avgChorus <= avgVerse) {
      checks.push({ level: 'warn', msg: `Weak contrast: chorus intensity ${avgChorus.toFixed(2)} ≤ verse ${avgVerse.toFixed(2)}` });
    } else {
      const ratio = avgChorus / avgVerse;
      checks.push({ level: 'pass', msg: `Energy contrast: chorus/verse ratio ${ratio.toFixed(2)}x` });
    }
  }

  // 4. Chorus/drop energy floor
  for (const section of choruses) {
    if (section.intensity < 0.5) {
      checks.push({ level: 'warn', msg: `${section.name} intensity too low: ${section.intensity.toFixed(2)} (expected ≥0.5)` });
    }
  }

  // 5. Intro/outro should be low energy
  const intros = sections.filter(s => s.name === 'intro');
  const outros = sections.filter(s => s.name === 'outro');
  for (const section of [...intros, ...outros]) {
    if (section.intensity > 0.6) {
      checks.push({ level: 'warn', msg: `${section.name} intensity too high: ${section.intensity.toFixed(2)} (expected ≤0.6)` });
    }
  }

  return checks;
}

// ─── Audio Quality Evaluation ───────────────────────────────

/**
 * Evaluate audio quality of the rendered buffer.
 * @param {Float32Array} buffer - Mono or interleaved audio
 * @returns {{ level: string, msg: string }[]}
 */
export function evaluateAudio(buffer) {
  const checks = [];
  if (!buffer || buffer.length === 0) {
    checks.push({ level: 'error', msg: 'Empty audio buffer' });
    return checks;
  }

  // 1. Clipping detection
  let clipCount = 0;
  for (let i = 0; i < buffer.length; i++) {
    if (Math.abs(buffer[i]) > 0.99) clipCount++;
  }
  const clipRatio = clipCount / buffer.length;
  if (clipRatio > 0.001) {
    checks.push({ level: 'error', msg: `Clipping: ${clipCount} samples (${(clipRatio * 100).toFixed(3)}%)` });
  } else if (clipCount > 0) {
    checks.push({ level: 'warn', msg: `Minor clipping: ${clipCount} samples` });
  } else {
    checks.push({ level: 'pass', msg: 'No clipping detected' });
  }

  // 2. Silence detection (dead air > 2 seconds)
  let silentRun = 0;
  let silentGaps = 0;
  const silenceThreshold = 0.001;
  const silenceSamples = SAMPLE_RATE * 2;
  for (let i = 0; i < buffer.length; i++) {
    if (Math.abs(buffer[i]) < silenceThreshold) {
      silentRun++;
      if (silentRun === silenceSamples) {
        silentGaps++;
      }
    } else {
      silentRun = 0;
    }
  }
  if (silentGaps > 0) {
    checks.push({ level: 'warn', msg: `${silentGaps} silent gap(s) > 2 seconds` });
  } else {
    checks.push({ level: 'pass', msg: 'No dead air detected' });
  }

  // 3. Dynamic range (crest factor)
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
    peak = Math.max(peak, Math.abs(buffer[i]));
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms === 0 || peak === 0) {
    checks.push({ level: 'error', msg: 'Silent output (zero RMS)' });
    return checks;
  }
  const crestFactorDb = 20 * Math.log10(peak / rms);
  if (crestFactorDb < 3) {
    checks.push({ level: 'warn', msg: `Over-compressed: crest factor ${crestFactorDb.toFixed(1)} dB (expected 6-14)` });
  } else if (crestFactorDb > 20) {
    checks.push({ level: 'warn', msg: `Very dynamic: crest factor ${crestFactorDb.toFixed(1)} dB (expected 6-14)` });
  } else {
    checks.push({ level: 'pass', msg: `Dynamic range: crest factor ${crestFactorDb.toFixed(1)} dB` });
  }

  // 4. Peak level
  if (peak < 0.3) {
    checks.push({ level: 'warn', msg: `Low output level: peak ${peak.toFixed(3)} (expected >0.5)` });
  } else {
    checks.push({ level: 'pass', msg: `Peak level: ${peak.toFixed(3)}` });
  }

  return checks;
}

// ─── Harmony Evaluation ─────────────────────────────────────

/**
 * Evaluate harmonic quality of the arrangement.
 * Checks bass-chord alignment, climax positioning.
 * @param {Object} arrangement - Composer output
 * @returns {{ level: string, msg: string }[]}
 */
export function evaluateHarmony(arrangement) {
  const checks = [];
  const sections = arrangement.sections || [];

  // 1. Bass-chord root alignment on downbeats
  let totalDownbeats = 0;
  let alignedDownbeats = 0;
  for (const section of sections) {
    const bassNotes = section._bassNotes || [];
    const progression = section._progression || [];
    if (!bassNotes.length || !progression.length) continue;

    for (const entry of bassNotes) {
      // Check downbeats (beat 0, 4, 8, ...)
      if (entry.beat % 4 === 0) {
        totalDownbeats++;
        if (entry.note === entry.chordRoot) {
          alignedDownbeats++;
        }
      }
    }
  }

  if (totalDownbeats > 0) {
    const alignPct = (alignedDownbeats / totalDownbeats) * 100;
    if (alignPct >= 80) {
      checks.push({ level: 'pass', msg: `Bass-chord alignment: ${alignPct.toFixed(0)}% root on downbeats (${alignedDownbeats}/${totalDownbeats})` });
    } else if (alignPct >= 60) {
      checks.push({ level: 'warn', msg: `Bass-chord alignment weak: ${alignPct.toFixed(0)}% root on downbeats` });
    } else {
      checks.push({ level: 'error', msg: `Bass-chord misalignment: ${alignPct.toFixed(0)}% root on downbeats (expected ≥80%)` });
    }
  }

  // 2. Climax positioning — peak energy sections should be in the second half
  if (sections.length >= 4) {
    const midpoint = Math.floor(sections.length / 2);
    const firstHalf = sections.slice(0, midpoint);
    const secondHalf = sections.slice(midpoint);
    const maxFirst = Math.max(...firstHalf.map(s => s.intensity));
    const maxSecond = Math.max(...secondHalf.map(s => s.intensity));
    if (maxSecond >= maxFirst) {
      checks.push({ level: 'pass', msg: `Climax in second half (peak ${maxSecond.toFixed(2)})` });
    } else {
      checks.push({ level: 'warn', msg: `Climax in first half (${maxFirst.toFixed(2)} > ${maxSecond.toFixed(2)})` });
    }
  }

  return checks;
}

// ─── Arrangement Evaluation ─────────────────────────────────

/**
 * Evaluate arrangement quality.
 * @param {Object} arrangement - Composer output
 * @returns {{ level: string, msg: string }[]}
 */
export function evaluateArrangement(arrangement) {
  const checks = [];
  const sections = arrangement.sections || [];

  // 1. Track density should increase with energy
  const trackCounts = sections.map(s => {
    let count = 0;
    if (s.drums) {
      for (const [key, buf] of Object.entries(s.drums)) {
        if (!key.startsWith('_') && buf instanceof Float32Array && hasAudio(buf)) count++;
      }
    }
    if (s.chords && hasAudio(s.chords)) count++;
    if (s.bass && hasAudio(s.bass)) count++;
    if (s.melody && hasAudio(s.melody)) count++;
    if (s.counterMelody && hasAudio(s.counterMelody)) count++;
    if (s.arp && hasAudio(s.arp)) count++;
    if (s.pad && hasAudio(s.pad)) count++;
    return { name: s.name, count, intensity: s.intensity };
  });

  // Check correlation: higher intensity sections should have more tracks
  const sorted = [...trackCounts].sort((a, b) => a.intensity - b.intensity);
  if (sorted.length >= 3) {
    const lowThird = sorted.slice(0, Math.ceil(sorted.length / 3));
    const highThird = sorted.slice(-Math.ceil(sorted.length / 3));
    const avgLow = lowThird.reduce((s, t) => s + t.count, 0) / lowThird.length;
    const avgHigh = highThird.reduce((s, t) => s + t.count, 0) / highThird.length;
    if (avgHigh > avgLow) {
      checks.push({ level: 'pass', msg: `Track density correlates with energy (low=${avgLow.toFixed(1)}, high=${avgHigh.toFixed(1)} tracks)` });
    } else {
      checks.push({ level: 'warn', msg: `Track density flat: low-energy ${avgLow.toFixed(1)} tracks, high-energy ${avgHigh.toFixed(1)} tracks` });
    }
  }

  // 2. Section variety: second occurrence of a section should differ from first
  const sectionsByName = {};
  for (const s of sections) {
    if (!sectionsByName[s.name]) sectionsByName[s.name] = [];
    sectionsByName[s.name].push(s);
  }
  for (const [name, occurrences] of Object.entries(sectionsByName)) {
    if (occurrences.length >= 2) {
      const first = occurrences[0];
      const second = occurrences[1];
      // Check track-count/intensity deltas and lightweight audio fingerprints.
      const countFirst = countTracks(first);
      const countSecond = countTracks(second);
      const sigFirst = sectionSignature(first);
      const sigSecond = sectionSignature(second);
      const sameShape = signaturesSimilar(sigFirst, sigSecond);

      if (countFirst !== countSecond || Math.abs(first.intensity - second.intensity) > 0.05 || !sameShape) {
        checks.push({ level: 'pass', msg: `${name} 2 differs from ${name} 1 (tracks: ${countFirst}→${countSecond})` });
      } else {
        checks.push({ level: 'warn', msg: `${name} 2 identical to ${name} 1 (both ${countFirst} tracks, same intensity)` });
      }
    }
  }

  // 3. Transitions: should have fills/risers before chorus/drop
  for (let i = 0; i < sections.length - 1; i++) {
    const next = sections[i + 1];
    if (next.name === 'chorus' || next.name === 'drop') {
      const current = sections[i];
      const hasTransition = current.drums?._transition instanceof Float32Array;
      if (hasTransition) {
        checks.push({ level: 'pass', msg: `Transition before ${next.name} (from ${current.name})` });
      } else {
        checks.push({ level: 'warn', msg: `No transition before ${next.name} (from ${current.name})` });
      }
    }
  }

  return checks;
}

// ─── Helpers ────────────────────────────────────────────────

function hasAudio(buffer) {
  if (!(buffer instanceof Float32Array)) return false;
  // Scan across the full buffer with bounded work: step by 64 samples.
  // This catches tracks that start later in a section.
  for (let i = 0; i < buffer.length; i += 64) {
    if (Math.abs(buffer[i]) > 0.001) return true;
  }
  // Fallback: ensure short buffers still get full resolution.
  if (buffer.length < 64) {
    for (let i = 0; i < buffer.length; i++) {
      if (Math.abs(buffer[i]) > 0.001) return true;
    }
  }
  return false;
}

function countTracks(section) {
  let count = 0;
  if (section.drums) {
    for (const [key, buf] of Object.entries(section.drums)) {
      if (!key.startsWith('_') && buf instanceof Float32Array && hasAudio(buf)) count++;
    }
  }
  if (section.chords && hasAudio(section.chords)) count++;
  if (section.bass && hasAudio(section.bass)) count++;
  if (section.melody && hasAudio(section.melody)) count++;
  if (section.counterMelody && hasAudio(section.counterMelody)) count++;
  if (section.arp && hasAudio(section.arp)) count++;
  if (section.pad && hasAudio(section.pad)) count++;
  return count;
}

function trackProfile(buffer) {
  if (!(buffer instanceof Float32Array) || buffer.length === 0) return null;
  let sumSq = 0;
  let nonSilent = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = buffer[i];
    sumSq += v * v;
    if (Math.abs(v) > 0.001) nonSilent++;
  }
  return {
    rms: Math.sqrt(sumSq / buffer.length),
    activity: nonSilent / buffer.length,
  };
}

function sectionSignature(section) {
  const signature = {};
  const drumEntries = Object.entries(section.drums || {}).filter(([name]) => !name.startsWith('_'));
  for (const [name, buf] of drumEntries) {
    signature[name] = trackProfile(buf);
  }

  const harmonicTracks = ['chords', 'bass', 'melody', 'counterMelody', 'arp', 'pad'];
  for (const name of harmonicTracks) {
    signature[name] = trackProfile(section[name]);
  }

  return signature;
}

function signaturesSimilar(a, b) {
  const tracks = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const track of tracks) {
    const p1 = a[track];
    const p2 = b[track];
    if (!p1 && !p2) continue;
    if (!p1 || !p2) return false;
    if (Math.abs(p1.rms - p2.rms) > 0.01) return false;
    if (Math.abs(p1.activity - p2.activity) > 0.05) return false;
  }
  return true;
}

// ─── Main Evaluator ─────────────────────────────────────────

/**
 * Run all evaluation checks on a composition.
 *
 * @param {Object} arrangement - Output from Composer.compose()
 * @param {Float32Array} [audioBuffer] - Rendered audio (mono/left channel), optional
 * @returns {{ structure: Object[], audio: Object[], arrangement: Object[], summary: { pass: number, warn: number, error: number, score: number } }}
 */
export function evaluateSong(arrangement, audioBuffer = null) {
  const structure = evaluateStructure(arrangement);
  const audio = audioBuffer ? evaluateAudio(audioBuffer) : [];
  const harmony = evaluateHarmony(arrangement);
  const arr = evaluateArrangement(arrangement);

  const allChecks = [...structure, ...audio, ...harmony, ...arr];
  const pass = allChecks.filter(c => c.level === 'pass').length;
  const warn = allChecks.filter(c => c.level === 'warn').length;
  const error = allChecks.filter(c => c.level === 'error').length;

  // Score: 100 = perfect, -5 per warning, -15 per error
  const score = Math.max(0, Math.min(100,
    100 - warn * 5 - error * 15
  ));

  return {
    structure,
    audio,
    harmony,
    arrangement: arr,
    summary: { pass, warn, error, score },
  };
}

/**
 * Format evaluation results as a human-readable report.
 * @param {Object} results - Output from evaluateSong()
 * @returns {string}
 */
export function formatReport(results) {
  const lines = [];
  const icon = { pass: '  ✓', warn: '  ⚠', error: '  ✗' };

  lines.push('── Structure ──');
  for (const check of results.structure) {
    lines.push(`${icon[check.level]} ${check.msg}`);
  }

  if (results.audio.length) {
    lines.push('── Audio ──');
    for (const check of results.audio) {
      lines.push(`${icon[check.level]} ${check.msg}`);
    }
  }

  if (results.harmony && results.harmony.length) {
    lines.push('── Harmony ──');
    for (const check of results.harmony) {
      lines.push(`${icon[check.level]} ${check.msg}`);
    }
  }

  lines.push('── Arrangement ──');
  for (const check of results.arrangement) {
    lines.push(`${icon[check.level]} ${check.msg}`);
  }

  const { pass, warn, error, score } = results.summary;
  lines.push('');
  lines.push(`Score: ${score}/100  (${pass} pass, ${warn} warn, ${error} error)`);

  return lines.join('\n');
}
