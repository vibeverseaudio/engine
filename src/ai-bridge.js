/**
 * AI Bridge — communicates with the Python AI sample generation server.
 * Uses Node.js built-in http module only (zero dependencies).
 */

import http from 'http';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

const AI_SERVER_HOST = 'localhost';
const AI_SERVER_PORT = 8000;

/**
 * Make an HTTP request to the AI server.
 * @param {string} method
 * @param {string} path
 * @param {Object|null} body
 * @param {number} timeout - Timeout in ms
 * @returns {Promise<{statusCode: number, headers: Object, body: Buffer}>}
 */
function request(method, path, body = null, timeout = 120000) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: AI_SERVER_HOST,
      port: AI_SERVER_PORT,
      path,
      method,
      headers: {},
      timeout,
    };

    if (body) {
      const data = JSON.stringify(body);
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['Content-Length'] = Buffer.byteLength(data);
    }

    const req = http.request(opts, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('AI server request timed out'));
    });

    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

/**
 * Check if the AI server is available.
 * @returns {Promise<{available: boolean, device?: string, models?: string[], gpu?: boolean}>}
 */
export async function checkAiServer() {
  try {
    const res = await request('GET', '/status', null, 2000);
    if (res.statusCode === 200) {
      return JSON.parse(res.body.toString());
    }
    return { available: false };
  } catch {
    return { available: false };
  }
}

/**
 * List available models from the AI server.
 * @returns {Promise<Object[]>}
 */
export async function listModels() {
  const res = await request('GET', '/models', null, 5000);
  if (res.statusCode !== 200) {
    throw new Error(`Failed to list models: ${res.statusCode}`);
  }
  return JSON.parse(res.body.toString());
}

/**
 * Generate an AI sample.
 * @param {Object} opts
 * @param {string} opts.prompt - Text description
 * @param {string} [opts.type='one-shot'] - 'one-shot' or 'loop'
 * @param {number} [opts.duration=5]
 * @param {number} [opts.bpm]
 * @param {string} [opts.key]
 * @param {string} [opts.model='stable-audio']
 * @param {number} [opts.sampleRate=44100]
 * @returns {Promise<Buffer>} WAV data
 */
export async function generateAiSample(opts) {
  const body = {
    prompt: opts.prompt,
    type: opts.type || 'one-shot',
    duration: opts.duration || 5,
    bpm: opts.bpm || undefined,
    key: opts.key || undefined,
    model: opts.model || 'stable-audio',
    sample_rate: opts.sampleRate || 44100,
  };

  const res = await request('POST', '/generate', body, 120000);
  if (res.statusCode !== 200) {
    const errMsg = res.body.toString();
    throw new Error(`AI generation failed (${res.statusCode}): ${errMsg}`);
  }

  return res.body;
}

/**
 * Generate a sample and save it to disk + catalog it.
 * @param {Object} opts - Generation options (prompt, type, duration, etc.)
 * @param {Object} catalog - SampleCatalog instance
 * @param {string} samplesDir - Directory to save samples
 * @returns {Promise<Object>} Catalog entry
 */
export async function generateAndCatalog(opts, catalog, samplesDir) {
  const wavBuffer = await generateAiSample(opts);

  // Save to ai-generated subdirectory
  const subdir = join(samplesDir, 'ai-generated');
  await mkdir(subdir, { recursive: true });

  const safeName = opts.prompt.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 50);
  const filename = `ai_${safeName}_${Date.now()}.wav`;
  const filePath = join(subdir, filename);
  await writeFile(filePath, wavBuffer);

  // Add to catalog
  const entry = catalog.add({
    name: safeName,
    type: opts.type === 'loop' ? 'synth' : (opts.type || 'synth'),
    key: opts.key || null,
    bpm: opts.bpm || null,
    tags: ['ai-generated', opts.model || 'stable-audio'],
    duration: opts.duration || 5,
    source: 'ai-generated',
    filePath,
  });

  await catalog.save();
  return entry;
}
