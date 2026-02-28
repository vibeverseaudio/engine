/**
 * Web UI Server
 *
 * Lightweight HTTP server (no dependencies) for the browser-based
 * music preview and arrangement interface.
 *
 * API endpoints:
 *   GET  /                    - Serve the web UI
 *   GET  /api/catalog         - Get sample catalog
 *   GET  /api/output          - List generated compositions
 *   POST /api/compose         - Generate a new composition
 *   GET  /api/audio/:file     - Stream audio files
 *   GET  /api/download/:file  - Download DAW project files
 */

import http from 'http';
import { readFile, readdir, stat } from 'fs/promises';
import { join, extname, basename, dirname } from 'path';
import { fileURLToPath } from 'url';

import { SampleCatalog } from '../catalog.js';
import { Composer } from '../composer.js';
import { Mixer } from '../mixer.js';
import { WavWriter } from '../utils/wav-writer.js';
import { NOTE_NAMES, pick } from '../utils/music-theory.js';
import { SAMPLE_RATE } from '../generator.js';
import { generateReaperProject } from '../exporters/reaper-project.js';
import { generateAbletonProject } from '../exporters/ableton-project.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..', '..');
const SAMPLES_DIR = join(PROJECT_ROOT, 'samples');
const OUTPUT_DIR = join(PROJECT_ROOT, 'output');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.rpp': 'application/octet-stream',
  '.als': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/**
 * Start the web UI server.
 */
export function startServer(port = 3000) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://localhost:${port}`);
      const path = url.pathname;

      // CORS headers
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // API routes
      if (path === '/api/catalog') {
        await handleCatalog(req, res);
      } else if (path === '/api/output') {
        await handleOutput(req, res);
      } else if (path === '/api/compose' && req.method === 'POST') {
        await handleCompose(req, res);
      } else if (path.startsWith('/api/audio/')) {
        await handleAudio(req, res, path);
      } else if (path.startsWith('/api/download/')) {
        await handleDownload(req, res, path);
      } else {
        // Serve static UI
        await handleStatic(req, res, path);
      }
    } catch (err) {
      console.error('Server error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  });

  server.listen(port, () => {
    console.log(`\n╔═══════════════════════════════════════════════════════╗`);
    console.log(`║         AI Music Samples - Web UI                     ║`);
    console.log(`║                                                       ║`);
    console.log(`║  Open in browser: http://localhost:${port}              ║`);
    console.log(`╚═══════════════════════════════════════════════════════╝\n`);
  });

  return server;
}

// ─── Route Handlers ───────────────────────────────────────────

async function handleCatalog(req, res) {
  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();
  const summary = catalog.summary();

  sendJSON(res, {
    summary,
    samples: catalog.samples.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      key: s.key,
      tags: s.tags,
      duration: s.duration,
    })),
  });
}

async function handleOutput(req, res) {
  try {
    const files = await readdir(OUTPUT_DIR);
    const compositions = [];

    for (const file of files) {
      const filePath = join(OUTPUT_DIR, file);
      const fileStat = await stat(filePath);

      if (fileStat.isFile() && file.endsWith('.wav') && !file.includes('_stems')) {
        // Parse filename: genre_key_bpm_timestamp.wav
        const base = file.replace('.wav', '');
        const parts = base.split('_');
        const genre = parts[0];
        const key = parts[1];
        const bpm = parts[2]?.replace('bpm', '');

        // Check for associated stems and DAW files
        const stemsDir = join(OUTPUT_DIR, `${base}_stems`);
        let stems = [];
        try {
          const stemFiles = await readdir(stemsDir);
          stems = stemFiles.filter(f => f.endsWith('.wav')).map(f => ({
            name: f.replace('.wav', ''),
            path: `/api/audio/${base}_stems/${f}`,
          }));
        } catch { /* no stems */ }

        compositions.push({
          id: base,
          filename: file,
          genre,
          key,
          bpm: parseInt(bpm) || 0,
          size: fileStat.size,
          created: fileStat.mtime,
          audioUrl: `/api/audio/${file}`,
          stems,
          rppUrl: files.includes(`${base}.rpp`) ? `/api/download/${base}.rpp` : null,
          alsUrl: files.includes(`${base}.als`) ? `/api/download/${base}.als` : null,
        });
      }
    }

    // Sort by creation date (newest first)
    compositions.sort((a, b) => new Date(b.created) - new Date(a.created));
    sendJSON(res, { compositions });
  } catch {
    sendJSON(res, { compositions: [] });
  }
}

async function handleCompose(req, res) {
  const body = await readBody(req);
  const opts = JSON.parse(body);

  // Load catalog
  const catalog = new SampleCatalog(SAMPLES_DIR);
  await catalog.load();

  // Compose
  const composer = new Composer({
    key: opts.key || pick(NOTE_NAMES),
    bpm: opts.bpm || pick([85, 90, 100, 110, 120, 128, 140]),
    genre: opts.genre || pick(['pop', 'lofi', 'edm', 'hiphop']),
    structure: opts.structure || 'simple',
    humanize: opts.humanize !== false,
    useMarkov: opts.useMarkov !== false,
    catalog,
  });

  const arrangement = composer.compose();

  // Mix
  const mixer = new Mixer({ sampleRate: arrangement.sampleRate });
  const audio = mixer.render(arrangement);

  // Export
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `${composer.genre}_${composer.key}_${composer.bpm}bpm_${timestamp}`;

  const mixPath = join(OUTPUT_DIR, `${filename}.wav`);
  const result = await mixer.exportWav(audio, mixPath);

  // Export stems
  const stemsDir = join(OUTPUT_DIR, `${filename}_stems`);
  const stems = await mixer.exportStems(arrangement, stemsDir);

  // Generate DAW projects
  const dawOpts = {
    stems,
    bpm: composer.bpm,
    sampleRate: SAMPLE_RATE,
    duration: result.duration,
    key: composer.key,
    genre: composer.genre,
  };

  await generateReaperProject({ ...dawOpts, projectPath: join(OUTPUT_DIR, `${filename}.rpp`) });
  await generateAbletonProject({ ...dawOpts, projectPath: join(OUTPUT_DIR, `${filename}.als`) });

  sendJSON(res, {
    id: filename,
    genre: composer.genre,
    key: composer.key,
    bpm: composer.bpm,
    duration: result.duration,
    audioUrl: `/api/audio/${filename}.wav`,
    stems: stems.map(s => ({
      name: s.name,
      path: `/api/audio/${filename}_stems/${basename(s.path)}`,
    })),
    rppUrl: `/api/download/${filename}.rpp`,
    alsUrl: `/api/download/${filename}.als`,
  });
}

async function handleAudio(req, res, path) {
  const filePath = join(OUTPUT_DIR, decodeURIComponent(path.replace('/api/audio/', '')));
  await streamFile(res, filePath);
}

async function handleDownload(req, res, path) {
  const fileName = decodeURIComponent(path.replace('/api/download/', ''));
  const filePath = join(OUTPUT_DIR, fileName);
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  await streamFile(res, filePath);
}

async function handleStatic(req, res, path) {
  let filePath;
  if (path === '/' || path === '/index.html') {
    filePath = join(__dirname, 'public', 'index.html');
  } else {
    filePath = join(__dirname, 'public', path);
  }

  await streamFile(res, filePath);
}

// ─── Helpers ──────────────────────────────────────────────────

function sendJSON(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', reject);
  });
}

async function streamFile(res, filePath) {
  try {
    const data = await readFile(filePath);
    const ext = extname(filePath);
    const mime = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': data.length,
    });
    res.end(data);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}
