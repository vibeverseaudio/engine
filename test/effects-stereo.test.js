/**
 * Tests for stereo width effects: Haas widening and Mid/Side processing.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { haasWiden, midSideProcess } from '../src/effects.js';

// Generate a simple test signal
function makeSine(freq, length, sampleRate = 44100) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = Math.sin(2 * Math.PI * freq * i / sampleRate);
  }
  return buf;
}

function rms(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

describe('haasWiden', () => {
  it('amount=0 leaves channels unchanged', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(440, 4410);
    const result = haasWiden(left, right, { delayMs: 8, amount: 0 });

    // Left should be identical
    for (let i = 0; i < left.length; i++) {
      assert.ok(Math.abs(result.left[i] - left[i]) < 1e-6,
        `Left sample ${i} should be unchanged`);
    }
    // Right with amount=0 should be identical (1-0)*right + 0*delayed = right
    for (let i = 0; i < right.length; i++) {
      assert.ok(Math.abs(result.right[i] - right[i]) < 1e-6,
        `Right sample ${i} should be unchanged`);
    }
  });

  it('amount=1 fully delays right channel', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(440, 4410);
    const delayMs = 10;
    const delaySamples = Math.floor((delayMs / 1000) * 44100);
    const result = haasWiden(left, right, { delayMs, amount: 1.0 });

    // Right channel at position 0 to delaySamples-1 should be 0 (no delayed signal yet)
    for (let i = 0; i < delaySamples; i++) {
      assert.ok(Math.abs(result.right[i]) < 1e-6,
        `Right sample ${i} should be zero before delay kicks in`);
    }

    // After delay, right should match delayed right
    for (let i = delaySamples; i < Math.min(right.length, delaySamples + 100); i++) {
      assert.ok(Math.abs(result.right[i] - right[i - delaySamples]) < 1e-6,
        `Right sample ${i} should be delayed signal`);
    }
  });

  it('left channel is always passed through unchanged', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(880, 4410);
    const result = haasWiden(left, right, { delayMs: 8, amount: 0.5 });

    for (let i = 0; i < left.length; i++) {
      assert.ok(Math.abs(result.left[i] - left[i]) < 1e-6,
        `Left should pass through unchanged at sample ${i}`);
    }
  });

  it('returns Float32Arrays of same length', () => {
    const left = makeSine(440, 1000);
    const right = makeSine(440, 1000);
    const result = haasWiden(left, right, { delayMs: 5, amount: 0.3 });
    assert.ok(result.left instanceof Float32Array);
    assert.ok(result.right instanceof Float32Array);
    assert.strictEqual(result.left.length, 1000);
    assert.strictEqual(result.right.length, 1000);
  });
});

describe('midSideProcess', () => {
  it('width=0 produces mono (L=R)', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(880, 4410);
    const result = midSideProcess(left, right, { width: 0 });

    // Width=0 means side=0, so L=R=mid
    for (let i = 0; i < result.left.length; i++) {
      assert.ok(Math.abs(result.left[i] - result.right[i]) < 1e-6,
        `Width=0 should produce mono at sample ${i}`);
    }
  });

  it('width=1 leaves signal unchanged', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(880, 4410);
    const result = midSideProcess(left, right, { width: 1.0 });

    for (let i = 0; i < left.length; i++) {
      assert.ok(Math.abs(result.left[i] - left[i]) < 1e-6,
        `Left should be unchanged at width=1, sample ${i}`);
      assert.ok(Math.abs(result.right[i] - right[i]) < 1e-6,
        `Right should be unchanged at width=1, sample ${i}`);
    }
  });

  it('width>1 increases side energy', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(880, 4410);

    // Measure side energy (L-R) at width=1 vs width=2
    const normal = midSideProcess(left, right, { width: 1.0 });
    const wide = midSideProcess(left, right, { width: 2.0 });

    let sideNormal = 0, sideWide = 0;
    for (let i = 0; i < left.length; i++) {
      const sn = normal.left[i] - normal.right[i];
      const sw = wide.left[i] - wide.right[i];
      sideNormal += sn * sn;
      sideWide += sw * sw;
    }

    assert.ok(sideWide > sideNormal,
      `Width=2 should have more side energy: ${sideWide.toFixed(2)} > ${sideNormal.toFixed(2)}`);
  });

  it('width<1 decreases side energy', () => {
    const left = makeSine(440, 4410);
    const right = makeSine(880, 4410);

    const normal = midSideProcess(left, right, { width: 1.0 });
    const narrow = midSideProcess(left, right, { width: 0.5 });

    let sideNormal = 0, sideNarrow = 0;
    for (let i = 0; i < left.length; i++) {
      const sn = normal.left[i] - normal.right[i];
      const sw = narrow.left[i] - narrow.right[i];
      sideNormal += sn * sn;
      sideNarrow += sw * sw;
    }

    assert.ok(sideNarrow < sideNormal,
      `Width=0.5 should have less side energy: ${sideNarrow.toFixed(2)} < ${sideNormal.toFixed(2)}`);
  });

  it('preserves mid content at all widths', () => {
    const left = makeSine(440, 4410);
    const right = new Float32Array(left); // Same signal = pure mid
    const wide = midSideProcess(left, right, { width: 2.0 });

    // Pure mid signal: side=0, so width doesn't matter
    for (let i = 0; i < left.length; i++) {
      assert.ok(Math.abs(wide.left[i] - left[i]) < 1e-6,
        `Pure mid signal should be unchanged even at width=2`);
    }
  });

  it('returns Float32Arrays of same length', () => {
    const left = makeSine(440, 1000);
    const right = makeSine(440, 1000);
    const result = midSideProcess(left, right, { width: 1.5 });
    assert.ok(result.left instanceof Float32Array);
    assert.ok(result.right instanceof Float32Array);
    assert.strictEqual(result.left.length, 1000);
    assert.strictEqual(result.right.length, 1000);
  });
});
