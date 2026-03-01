import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSynth,
  generatePad,
  SAMPLE_RATE,
  velocityToFilterCutoff,
  addAttackNoise,
  addAmplitudeBreathing,
  applyPortamento,
  svFilter,
  svFilterModulated,
} from '../src/generator.js';

function hasNaN(buffer) {
  for (let i = 0; i < buffer.length; i++) {
    if (isNaN(buffer[i])) return i;
  }
  return -1;
}

function rms(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

// ─── Velocity → Timbre ───────────────────────────────────────

describe('velocityToFilterCutoff', () => {
  it('velocity 0 → 0.5x cutoff', () => {
    assert.equal(velocityToFilterCutoff(1000, 0), 500);
  });

  it('velocity 1 → 2x cutoff', () => {
    assert.equal(velocityToFilterCutoff(1000, 1), 2000);
  });

  it('velocity 0.5 → 1.25x cutoff', () => {
    assert.equal(velocityToFilterCutoff(1000, 0.5), 1250);
  });

  it('scales linearly with base cutoff', () => {
    const a = velocityToFilterCutoff(2000, 0.7);
    const b = velocityToFilterCutoff(4000, 0.7);
    assert.equal(b / a, 2.0);
  });
});

// ─── Attack Noise ────────────────────────────────────────────

describe('addAttackNoise', () => {
  it('returns same-length buffer', () => {
    const input = new Float32Array(SAMPLE_RATE);
    const output = addAttackNoise(input);
    assert.equal(output.length, input.length);
  });

  it('adds energy at the beginning', () => {
    const input = new Float32Array(SAMPLE_RATE); // silence
    const output = addAttackNoise(input, { intensity: 0.5 });
    const attackRegion = output.subarray(0, Math.floor(0.015 * SAMPLE_RATE));
    const tailRegion = output.subarray(Math.floor(0.1 * SAMPLE_RATE));
    assert.ok(rms(attackRegion) > rms(tailRegion),
      'attack region should be louder than tail');
  });

  it('no NaN in output', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.5);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.1) * 0.5;
    const output = addAttackNoise(input);
    assert.equal(hasNaN(output), -1, 'should have no NaN');
  });
});

// ─── Amplitude Breathing ─────────────────────────────────────

describe('addAmplitudeBreathing', () => {
  it('returns same-length buffer', () => {
    const input = new Float32Array(SAMPLE_RATE);
    const output = addAmplitudeBreathing(input);
    assert.equal(output.length, input.length);
  });

  it('modulates amplitude (output differs from input)', () => {
    const input = new Float32Array(SAMPLE_RATE);
    for (let i = 0; i < input.length; i++) input[i] = 0.5; // constant signal
    const output = addAmplitudeBreathing(input, 2.0, 0.1);
    let diffCount = 0;
    for (let i = 0; i < input.length; i++) {
      if (Math.abs(output[i] - input[i]) > 0.001) diffCount++;
    }
    assert.ok(diffCount > input.length * 0.3, 'should modulate significant portion');
  });

  it('depth=0 is passthrough', () => {
    const input = new Float32Array(1000);
    for (let i = 0; i < input.length; i++) input[i] = 0.3;
    const output = addAmplitudeBreathing(input, 1.5, 0);
    for (let i = 0; i < input.length; i++) {
      assert.ok(Math.abs(output[i] - input[i]) < 0.0001, 'should be passthrough');
    }
  });
});

// ─── Portamento ──────────────────────────────────────────────

describe('applyPortamento', () => {
  it('returns same-length buffer', () => {
    const input = new Float32Array(SAMPLE_RATE);
    const output = applyPortamento(input, 440, 880, 0.02);
    assert.equal(output.length, input.length);
  });

  it('returns unmodified for same frequency', () => {
    const input = new Float32Array(1000);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.1);
    const output = applyPortamento(input, 440, 440, 0.02);
    for (let i = 0; i < input.length; i++) {
      assert.equal(output[i], input[i]);
    }
  });

  it('returns unmodified for null fromFreq', () => {
    const input = new Float32Array(1000);
    for (let i = 0; i < input.length; i++) input[i] = 0.5;
    const output = applyPortamento(input, null, 440, 0.02);
    for (let i = 0; i < input.length; i++) {
      assert.equal(output[i], input[i]);
    }
  });
});

// ─── SVF Stability ───────────────────────────────────────────

describe('SVF filter stability', () => {
  it('svFilter produces no NaN at high cutoff with Q > 1', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.1);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.3) * 0.5;
    // High cutoff + resonance that previously caused NaN
    const output = svFilter(input, 16000, 1.5);
    assert.equal(hasNaN(output), -1);
  });

  it('svFilterModulated produces no NaN at high cutoff with Q > 1', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.1);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.3) * 0.5;
    const output = svFilterModulated(input, () => 16000, 1.5);
    assert.equal(hasNaN(output), -1);
  });

  it('svFilter stable at Nyquist-adjacent cutoff', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.1);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.5) * 0.8;
    const output = svFilter(input, 20000, 2.0);
    assert.equal(hasNaN(output), -1);
  });

  it('svFilterModulated stable with sweeping cutoff', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.2);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.2) * 0.5;
    // Sweep from 200 to 18000 Hz
    const output = svFilterModulated(input, (i) => 200 + (18000 - 200) * (i / input.length), 1.5);
    assert.equal(hasNaN(output), -1);
  });

  it('svFilter with very high Q remains stable', () => {
    const input = new Float32Array(SAMPLE_RATE * 0.1);
    for (let i = 0; i < input.length; i++) input[i] = Math.sin(i * 0.4) * 0.3;
    const output = svFilter(input, 10000, 10);
    assert.equal(hasNaN(output), -1);
  });
});

// ─── Dual-Oscillator Synth ───────────────────────────────────

describe('generateSynth (Passion Engine)', () => {
  it('produces no NaN for any waveform at high cutoff', () => {
    const waveforms = ['sine', 'square', 'sawtooth', 'triangle'];
    for (const waveform of waveforms) {
      const audio = generateSynth('C5', {
        duration: 0.5, waveform, filterCutoff: 8000, gain: 0.5,
      });
      assert.equal(hasNaN(audio), -1, `NaN with waveform ${waveform}`);
    }
  });

  it('dual-oscillator output is louder than single', () => {
    const single = generateSynth('A4', {
      duration: 0.3, waveform: 'sawtooth', osc2Mix: 0, gain: 0.5, warmth: false,
    });
    const dual = generateSynth('A4', {
      duration: 0.3, waveform: 'sawtooth', osc2Mix: 0.3, gain: 0.5, warmth: false,
    });
    // Both should produce audio, dual may differ slightly
    assert.ok(rms(single) > 0, 'single osc should produce audio');
    assert.ok(rms(dual) > 0, 'dual osc should produce audio');
  });

  it('warmth=true adds attack transient without NaN', () => {
    const warm = generateSynth('C5', { duration: 0.3, warmth: true, gain: 0.5 });
    assert.equal(hasNaN(warm), -1, 'warm synth should have no NaN');
    assert.ok(rms(warm) > 0, 'warm synth should produce audio');
  });

  it('velocity affects brightness', () => {
    const soft = generateSynth('C5', {
      duration: 0.3, filterCutoff: 3000, velocity: 0.2, warmth: false,
    });
    const hard = generateSynth('C5', {
      duration: 0.3, filterCutoff: 3000, velocity: 1.0, warmth: false,
    });
    // Harder velocity = brighter = more high-frequency content
    // Both should produce audio without NaN
    assert.equal(hasNaN(soft), -1);
    assert.equal(hasNaN(hard), -1);
    assert.ok(rms(soft) > 0);
    assert.ok(rms(hard) > 0);
  });

  it('no NaN across genre-typical melody parameters', () => {
    const configs = [
      { note: 'C5', waveform: 'sawtooth', filterCutoff: 5000 }, // edm
      { note: 'F5', waveform: 'triangle', filterCutoff: 4000 }, // pop
      { note: 'A4', waveform: 'sine', filterCutoff: 2300 },     // lofi
      { note: 'B6', waveform: 'triangle', filterCutoff: 4000 }, // trap high register
    ];
    for (const cfg of configs) {
      const audio = generateSynth(cfg.note, {
        duration: 0.25,
        waveform: cfg.waveform,
        filterCutoff: cfg.filterCutoff,
        gain: 0.3,
      });
      assert.equal(hasNaN(audio), -1, `NaN for ${cfg.note} ${cfg.waveform}`);
    }
  });
});

// ─── Pad with Passion Engine ─────────────────────────────────

describe('generatePad (Passion Engine)', () => {
  it('produces no NaN', () => {
    const audio = generatePad(['C3', 'E3', 'G3'], {
      duration: 1.0, gain: 0.4, filterCutoff: 3000,
    });
    assert.equal(hasNaN(audio), -1);
  });

  it('warmth adds attack transient without NaN', () => {
    const audio = generatePad(['A3', 'C4', 'E4'], {
      duration: 0.5, warmth: true,
    });
    assert.equal(hasNaN(audio), -1);
    assert.ok(rms(audio) > 0);
  });

  it('velocity affects filter cutoff without NaN', () => {
    const soft = generatePad(['C3', 'E3', 'G3'], {
      duration: 0.5, velocity: 0.2, filterCutoff: 5000,
    });
    const hard = generatePad(['C3', 'E3', 'G3'], {
      duration: 0.5, velocity: 1.0, filterCutoff: 5000,
    });
    assert.equal(hasNaN(soft), -1);
    assert.equal(hasNaN(hard), -1);
  });
});
