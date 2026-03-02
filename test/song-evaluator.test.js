import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateStructure,
  evaluateAudio,
  evaluateArrangement,
  evaluateHarmony,
  evaluateSong,
  formatReport,
} from '../src/evaluation/song-evaluator.js';

// ─── Helpers ────────────────────────────────────────────────

const SAMPLE_RATE = 44100;

function makeSection(name, bars, intensity, opts = {}) {
  const duration = bars * 1.0; // 1 second per bar (simplified)
  const drums = {};
  if (opts.kick) drums.kick = makeTone(duration);
  if (opts.snare) drums.snare = makeTone(duration);
  if (opts.hihat) drums.hihat = makeTone(duration);
  return {
    name,
    bars,
    duration,
    intensity,
    drums,
    chords: opts.chords ? makeTone(duration) : null,
    bass: opts.bass ? makeTone(duration) : null,
    melody: opts.melody ? makeTone(duration) : null,
    arp: opts.arp ? makeTone(duration) : null,
  };
}

function makeTone(durationSec, amplitude = 0.5) {
  const samples = Math.floor(SAMPLE_RATE * durationSec);
  const buf = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    buf[i] = Math.sin(2 * Math.PI * 440 * i / SAMPLE_RATE) * amplitude;
  }
  return buf;
}

function makeArrangement(sections) {
  const totalDuration = sections.reduce((sum, s) => sum + s.duration, 0);
  return {
    sections,
    totalDuration,
    totalSamples: Math.floor(totalDuration * SAMPLE_RATE),
  };
}

// ─── Structure Tests ────────────────────────────────────────

describe('evaluateStructure', () => {
  it('passes for well-formed arrangement', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.2),
      makeSection('verse', 8, 0.4),
      makeSection('chorus', 8, 0.8),
      makeSection('verse', 8, 0.6),
      makeSection('chorus', 8, 0.85),
      makeSection('outro', 4, 0.2),
    ]);
    const checks = evaluateStructure(arr);
    const errors = checks.filter(c => c.level === 'error');
    assert.equal(errors.length, 0, 'Should have no errors');
  });

  it('warns when song is too short', () => {
    const arr = makeArrangement([
      makeSection('intro', 2, 0.2),
      makeSection('verse', 2, 0.4),
    ]);
    const checks = evaluateStructure(arr);
    const short = checks.find(c => c.msg.includes('too short'));
    assert.ok(short, 'Should warn about short duration');
  });

  it('warns on weak chorus/verse contrast', () => {
    const arr = makeArrangement([
      makeSection('verse', 8, 0.7),
      makeSection('chorus', 8, 0.5),
    ]);
    const checks = evaluateStructure(arr);
    const weak = checks.find(c => c.msg.includes('Weak contrast'));
    assert.ok(weak, 'Should warn about weak contrast');
  });

  it('warns on high-energy intro', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.8),
      makeSection('verse', 8, 0.5),
      makeSection('chorus', 8, 0.9),
    ]);
    const checks = evaluateStructure(arr);
    const hot = checks.find(c => c.msg.includes('intro') && c.msg.includes('too high'));
    assert.ok(hot, 'Should warn about hot intro');
  });

  it('warns on low-energy chorus', () => {
    const arr = makeArrangement([
      makeSection('verse', 8, 0.3),
      makeSection('chorus', 8, 0.4),
    ]);
    const checks = evaluateStructure(arr);
    const low = checks.find(c => c.msg.includes('too low'));
    assert.ok(low, 'Should warn about low chorus energy');
  });
});

// ─── Audio Tests ────────────────────────────────────────────

describe('evaluateAudio', () => {
  it('passes for clean audio', () => {
    const buf = makeTone(2, 0.7);
    const checks = evaluateAudio(buf);
    const errors = checks.filter(c => c.level === 'error');
    assert.equal(errors.length, 0, 'Should have no errors');
    const clip = checks.find(c => c.msg.includes('clipping') || c.msg.includes('Clipping'));
    assert.ok(!clip || clip.level === 'pass', 'Should not detect clipping');
  });

  it('detects clipping', () => {
    const buf = new Float32Array(SAMPLE_RATE * 2);
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.sin(2 * Math.PI * 440 * i / SAMPLE_RATE) * 2.0; // Way over 1.0
    }
    const checks = evaluateAudio(buf);
    const clip = checks.find(c => c.msg.includes('Clipping') || c.msg.includes('clipping'));
    assert.ok(clip, 'Should detect clipping');
    assert.ok(clip.level === 'error' || clip.level === 'warn');
  });

  it('detects silence', () => {
    const buf = new Float32Array(SAMPLE_RATE * 5); // 5 seconds of silence
    const checks = evaluateAudio(buf);
    const silent = checks.find(c => c.msg.includes('silent') || c.msg.includes('Silent') || c.msg.includes('zero RMS'));
    assert.ok(silent, 'Should detect silence');
  });

  it('detects dead air gaps', () => {
    const buf = new Float32Array(SAMPLE_RATE * 6);
    // First 1 second has audio, then 3 seconds of silence, then audio
    for (let i = 0; i < SAMPLE_RATE; i++) {
      buf[i] = Math.sin(2 * Math.PI * 440 * i / SAMPLE_RATE) * 0.5;
    }
    for (let i = SAMPLE_RATE * 4; i < SAMPLE_RATE * 6; i++) {
      buf[i] = Math.sin(2 * Math.PI * 440 * i / SAMPLE_RATE) * 0.5;
    }
    const checks = evaluateAudio(buf);
    const gap = checks.find(c => c.msg.includes('silent gap'));
    assert.ok(gap, 'Should detect silent gap');
  });

  it('reports dynamic range', () => {
    const buf = makeTone(2, 0.7);
    const checks = evaluateAudio(buf);
    const dr = checks.find(c => c.msg.includes('crest factor') || c.msg.includes('Dynamic range'));
    assert.ok(dr, 'Should report dynamic range');
  });

  it('handles empty buffer', () => {
    const checks = evaluateAudio(new Float32Array(0));
    assert.ok(checks.some(c => c.level === 'error'), 'Should error on empty buffer');
  });
});

// ─── Arrangement Tests ──────────────────────────────────────

describe('evaluateArrangement', () => {
  it('detects track density correlation with energy', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.15, { kick: true }),
      makeSection('verse', 8, 0.4, { kick: true, snare: true, bass: true }),
      makeSection('chorus', 8, 0.8, { kick: true, snare: true, hihat: true, bass: true, chords: true, melody: true }),
      makeSection('outro', 4, 0.2, { kick: true }),
    ]);
    const checks = evaluateArrangement(arr);
    const density = checks.find(c => c.msg.includes('density'));
    assert.ok(density, 'Should check track density');
    assert.equal(density.level, 'pass', 'Should pass density correlation');
  });

  it('warns on flat track density', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.15, { kick: true, snare: true, bass: true, chords: true }),
      makeSection('verse', 8, 0.4, { kick: true, snare: true, bass: true, chords: true }),
      makeSection('chorus', 8, 0.8, { kick: true, snare: true, bass: true, chords: true }),
    ]);
    const checks = evaluateArrangement(arr);
    const density = checks.find(c => c.msg.includes('density'));
    assert.ok(density, 'Should check track density');
    assert.equal(density.level, 'warn', 'Should warn on flat density');
  });

  it('detects section variety', () => {
    const arr = makeArrangement([
      makeSection('verse', 8, 0.4, { kick: true, snare: true }),
      makeSection('chorus', 8, 0.8, { kick: true, snare: true, melody: true }),
      makeSection('verse', 8, 0.6, { kick: true, snare: true, hihat: true }),
    ]);
    const checks = evaluateArrangement(arr);
    const variety = checks.find(c => c.msg.includes('verse 2 differs'));
    assert.ok(variety, 'Should detect verse variation');
    assert.equal(variety.level, 'pass');
  });
});

// ─── Harmony Tests ─────────────────────────────────────────

describe('evaluateHarmony', () => {
  it('passes when bass roots align on downbeats', () => {
    const arr = makeArrangement([
      {
        ...makeSection('verse', 8, 0.5),
        _bassNotes: [
          { beat: 0, note: 'C', chordRoot: 'C' },
          { beat: 4, note: 'F', chordRoot: 'F' },
          { beat: 8, note: 'G', chordRoot: 'G' },
          { beat: 12, note: 'C', chordRoot: 'C' },
        ],
        _progression: [{ root: 'C' }],
      },
    ]);
    const checks = evaluateHarmony(arr);
    const align = checks.find(c => c.msg.includes('Bass-chord alignment'));
    assert.ok(align, 'Should check alignment');
    assert.strictEqual(align.level, 'pass');
  });

  it('detects bass-chord misalignment', () => {
    const arr = makeArrangement([
      {
        ...makeSection('verse', 8, 0.5),
        _bassNotes: [
          { beat: 0, note: 'D', chordRoot: 'C' },
          { beat: 4, note: 'E', chordRoot: 'F' },
          { beat: 8, note: 'A', chordRoot: 'G' },
          { beat: 12, note: 'B', chordRoot: 'C' },
        ],
        _progression: [{ root: 'C' }],
      },
    ]);
    const checks = evaluateHarmony(arr);
    const align = checks.find(c => c.msg.includes('Bass-chord') || c.msg.includes('misalignment'));
    assert.ok(align, 'Should detect misalignment');
    assert.ok(align.level === 'error' || align.level === 'warn');
  });

  it('checks climax positioning in second half', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.2),
      makeSection('verse', 8, 0.4),
      makeSection('chorus', 8, 0.8),
      makeSection('outro', 4, 0.3),
    ]);
    const checks = evaluateHarmony(arr);
    const climax = checks.find(c => c.msg.includes('Climax'));
    assert.ok(climax, 'Should check climax position');
    assert.strictEqual(climax.level, 'pass');
  });

  it('warns when climax is in first half', () => {
    const arr = makeArrangement([
      makeSection('chorus', 8, 0.9),
      makeSection('verse', 8, 0.4),
      makeSection('bridge', 8, 0.3),
      makeSection('outro', 4, 0.2),
    ]);
    const checks = evaluateHarmony(arr);
    const climax = checks.find(c => c.msg.includes('Climax'));
    assert.ok(climax, 'Should check climax position');
    assert.strictEqual(climax.level, 'warn');
  });
});

// ─── Full Evaluation ────────────────────────────────────────

describe('evaluateSong', () => {
  it('returns complete evaluation with score', () => {
    const arr = makeArrangement([
      makeSection('intro', 4, 0.2, { kick: true }),
      makeSection('verse', 8, 0.4, { kick: true, snare: true, bass: true }),
      makeSection('chorus', 8, 0.8, { kick: true, snare: true, hihat: true, bass: true, chords: true, melody: true }),
      makeSection('outro', 4, 0.2, { kick: true }),
    ]);
    const audio = makeTone(arr.totalDuration, 0.7);
    const results = evaluateSong(arr, audio);

    assert.ok(Array.isArray(results.structure));
    assert.ok(Array.isArray(results.audio));
    assert.ok(Array.isArray(results.harmony));
    assert.ok(Array.isArray(results.arrangement));
    assert.ok(typeof results.summary.score === 'number');
    assert.ok(results.summary.score >= 0 && results.summary.score <= 100);
    assert.ok(typeof results.summary.pass === 'number');
    assert.ok(typeof results.summary.warn === 'number');
    assert.ok(typeof results.summary.error === 'number');
  });

  it('works without audio buffer', () => {
    const arr = makeArrangement([
      makeSection('verse', 8, 0.5),
      makeSection('chorus', 8, 0.8),
    ]);
    const results = evaluateSong(arr);
    assert.equal(results.audio.length, 0, 'Should skip audio checks');
    assert.ok(results.structure.length > 0);
  });

  it('score decreases with warnings and errors', () => {
    // Good arrangement
    const good = makeArrangement([
      makeSection('intro', 4, 0.2, { kick: true }),
      makeSection('verse', 8, 0.4, { kick: true, snare: true, bass: true }),
      makeSection('chorus', 8, 0.85, { kick: true, snare: true, hihat: true, bass: true, chords: true, melody: true }),
      makeSection('verse', 8, 0.6, { kick: true, snare: true, hihat: true, bass: true }),
      makeSection('chorus', 8, 0.85, { kick: true, snare: true, hihat: true, bass: true, chords: true, melody: true, arp: true }),
      makeSection('outro', 4, 0.2, { kick: true }),
    ]);
    const goodAudio = makeTone(good.totalDuration, 0.7);
    const goodScore = evaluateSong(good, goodAudio).summary.score;

    // Bad arrangement
    const bad = makeArrangement([
      makeSection('verse', 2, 0.7),
      makeSection('chorus', 2, 0.5),
    ]);
    const badAudio = new Float32Array(SAMPLE_RATE); // Very short, low level
    for (let i = 0; i < badAudio.length; i++) badAudio[i] = 0.01 * Math.sin(i);
    const badScore = evaluateSong(bad, badAudio).summary.score;

    assert.ok(goodScore > badScore, `Good score (${goodScore}) should beat bad score (${badScore})`);
  });
});

// ─── Format Report ──────────────────────────────────────────

describe('formatReport', () => {
  it('produces readable output', () => {
    const arr = makeArrangement([
      makeSection('verse', 8, 0.4, { kick: true }),
      makeSection('chorus', 8, 0.8, { kick: true, melody: true }),
    ]);
    const results = evaluateSong(arr, makeTone(arr.totalDuration, 0.7));
    const report = formatReport(results);

    assert.ok(typeof report === 'string');
    assert.ok(report.includes('Structure'));
    assert.ok(report.includes('Audio'));
    assert.ok(report.includes('Arrangement'));
    assert.ok(report.includes('Score:'));
  });
});
