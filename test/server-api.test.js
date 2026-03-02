import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { startServer } from '../src/web/server.js';

const PORT = 3456;
let server;

/** Simple HTTP request helper. */
function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    const req = http.request(opts, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        let json = null;
        try { json = JSON.parse(raw); } catch { /* not json */ }
        resolve({ status: res.statusCode, headers: res.headers, body: raw, json });
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

describe('Server API', () => {
  before((_, done) => {
    server = startServer(PORT);
    // Give server a moment to bind
    server.on('listening', done);
  });

  after((_, done) => {
    server.close(done);
  });

  // ─── Kits API ─────────────────────────────────────────────────

  describe('Kits API', () => {
    it('GET /api/kits returns array', async () => {
      const res = await request('GET', '/api/kits');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json.kits), 'should return kits array');
    });

    it('POST /api/kits saves a kit with id', async () => {
      const res = await request('POST', '/api/kits', {
        name: 'Test API Kit',
        slots: { kick: 'test-kick' },
      });
      assert.equal(res.status, 200);
      assert.ok(res.json.id, 'saved kit should have id');
      assert.equal(res.json.name, 'Test API Kit');
    });

    it('POST /api/kits/auto-generate creates a kit', async () => {
      const res = await request('POST', '/api/kits/auto-generate', { genre: 'lofi' });
      assert.equal(res.status, 200);
      assert.ok(res.json.id, 'auto-generated kit should have id');
      assert.ok(res.json.slots, 'should have slots');
    });

    it('DELETE /api/kits/:id removes existing kit', async () => {
      // Save one first
      const saveRes = await request('POST', '/api/kits', { name: 'To Delete', slots: {} });
      const id = saveRes.json.id;
      const res = await request('DELETE', `/api/kits/${id}`);
      assert.equal(res.status, 200);
      assert.equal(res.json.deleted, true);
    });

    it('DELETE /api/kits/:id returns false for nonexistent', async () => {
      const res = await request('DELETE', '/api/kits/nonexistent-kit-999');
      assert.equal(res.status, 200);
      assert.equal(res.json.deleted, false);
    });
  });

  // ─── Composition management ───────────────────────────────────

  describe('Composition management', () => {
    it('GET /api/output returns compositions array', async () => {
      const res = await request('GET', '/api/output');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json.compositions), 'should return compositions array');
    });

    it('PATCH /api/output/:id rejects missing name', async () => {
      const res = await request('PATCH', '/api/output/some-id', {});
      assert.equal(res.status, 400);
      assert.ok(res.json.error.includes('name'), 'should mention name');
    });

    it('DELETE /api/output/:id handles nonexistent gracefully', async () => {
      const res = await request('DELETE', '/api/output/nonexistent-comp-999');
      assert.equal(res.status, 200);
      assert.ok(res.json.deleted, 'should return id');
    });
  });

  // ─── Remix ────────────────────────────────────────────────────

  describe('Remix', () => {
    it('returns 400 without compositionId', async () => {
      const res = await request('POST', '/api/remix', {});
      assert.equal(res.status, 400);
      assert.ok(res.json.error.includes('compositionId'));
    });

    it('returns 404 for uncached composition', async () => {
      const res = await request('POST', '/api/remix', { compositionId: 'not-in-cache' });
      assert.equal(res.status, 404);
    });
  });

  // ─── AI proxy ─────────────────────────────────────────────────

  describe('AI proxy', () => {
    it('GET /api/ai-status returns available: false', async () => {
      const res = await request('GET', '/api/ai-status');
      assert.equal(res.status, 200);
      assert.equal(res.json.available, false);
    });

    it('POST /api/ai-generate returns 503 when server down', async () => {
      const res = await request('POST', '/api/ai-generate', {
        prompt: 'warm pad',
        type: 'one-shot',
      });
      assert.equal(res.status, 503);
    });

    it('POST /api/ai-generate returns 400 without prompt', async () => {
      const res = await request('POST', '/api/ai-generate', {});
      assert.equal(res.status, 400);
      assert.ok(res.json.error.includes('prompt'));
    });
  });

  // ─── Genre Presets ───────────────────────────────────────────────

  describe('Genre Presets', () => {
    it('GET /api/genre-presets returns genres and presets', async () => {
      const res = await request('GET', '/api/genre-presets');
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json.genres), 'should return genres array');
      assert.ok(res.json.genres.length >= 9, 'should have at least 9 genres');
      assert.ok(res.json.presets, 'should return presets object');
      assert.ok(res.json.presets.lofi, 'should have lofi preset');
      assert.ok(res.json.presets.edm, 'should have edm preset');
    });
  });

  // ─── CORS ─────────────────────────────────────────────────────

  describe('CORS', () => {
    it('OPTIONS returns 204 with CORS headers', async () => {
      const res = await request('OPTIONS', '/api/catalog');
      assert.equal(res.status, 204);
      assert.ok(res.headers['access-control-allow-origin'], 'should have CORS origin');
      assert.ok(res.headers['access-control-allow-methods'], 'should have CORS methods');
    });
  });

  describe('Path safety', () => {
    it('rejects traversal in /api/audio', async () => {
      const res = await request('GET', '/api/audio/%2e%2e/%2e%2e/package.json');
      assert.notEqual(res.status, 200);
      assert.ok(!res.body.includes('"name":"ai-music-engine"'), 'must not expose package.json');
    });

    it('rejects traversal in /api/download', async () => {
      const res = await request('GET', '/api/download/%2e%2e/%2e%2e/package.json');
      assert.notEqual(res.status, 200);
      assert.ok(!res.body.includes('"name":"ai-music-engine"'), 'must not expose package.json');
    });

    it('rejects traversal in static file routes', async () => {
      const res = await request('GET', '/%2e%2e/%2e%2e/package.json');
      assert.notEqual(res.status, 200);
      assert.ok(!res.body.includes('"name":"ai-music-engine"'), 'must not expose package.json');
    });
  });
});
