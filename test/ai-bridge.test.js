import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkAiServer } from '../src/ai-bridge.js';

describe('checkAiServer', () => {
  it('returns { available: false } when no server is running', async () => {
    const result = await checkAiServer();
    assert.equal(result.available, false);
  });

  it('does not throw on ECONNREFUSED', async () => {
    // Should resolve gracefully, not reject
    await assert.doesNotReject(() => checkAiServer());
  });

  it('completes within 3 seconds', async () => {
    const start = Date.now();
    await checkAiServer();
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 3000, `took ${elapsed}ms, expected < 3000ms`);
  });
});
