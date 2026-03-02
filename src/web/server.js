/**
 * Web UI Server
 *
 * Lightweight HTTP server (no dependencies) for the browser-based
 * music preview and arrangement interface.
 *
 * API endpoints:
 *   GET  /                    - Serve the web UI
 *   GET  /api/catalog         - Get sample catalog summary
 *   GET  /api/samples         - Full sample list with filtering
 *   GET  /api/sample-audio/:id - Stream sample audio for browser preview
 *   GET  /api/output          - List generated compositions
 *   POST /api/compose         - Generate a new composition
 *   GET  /api/audio/:file     - Stream audio files from output
 *   GET  /api/download/:file  - Download DAW project files
 */

import http from 'http';
import { readFile, readdir, stat, writeFile, unlink, rm } from 'fs/promises';
import { createReadStream } from 'fs';
import { join, extname, basename, dirname } from 'path';
import { fileURLToPath } from 'url';

import { SampleCatalog } from '../catalog.js';
import { Composer } from '../composer.js';
import { Mixer } from '../mixer.js';
import { NOTE_NAMES, pick, keysCompatible } from '../utils/music-theory.js';
import { SAMPLE_RATE } from '../generator.js';
import { generateReaperProject } from '../exporters/reaper-project.js';
import { generateAbletonProject } from '../exporters/ableton-project.js';
import { decodeAiff } from '../utils/aiff-reader.js';
import { WavWriter } from '../utils/wav-writer.js';
import { loadKits, saveKit, deleteKit, autoGenerateKit } from '../kits.js';
import { checkAiServer, generateAndCatalog } from '../ai-bridge.js';
import { GENRE_TRACK_PRESETS, PRESET_GENRES } from '../genre-presets.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..', '..');
const SAMPLES_DIR = join(PROJECT_ROOT, 'samples');
const OUTPUT_DIR = join(PROJECT_ROOT, 'output');
const KITS_DIR = join(PROJECT_ROOT, 'kits');
const PUBLIC_DIR = join(__dirname, 'public');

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

// ─── Catalog Cache ───────────────────────────────────────────

let cachedCatalog = null;

async function getCatalog() {
  if (!cachedCatalog) {
    cachedCatalog = new SampleCatalog(SAMPLES_DIR);
    await cachedCatalog.load();
  }
  return cachedCatalog;
}

function invalidateCatalog() {
  cachedCatalog = null;
}

// ─── Server ──────────────────────────────────────────────────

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
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // API routes
      if (path === '/api/catalog') {
        await handleCatalog(req, res);
      } else if (path === '/api/samples') {
        await handleSamples(req, res, url);
      } else if (path.startsWith('/api/sample-audio/')) {
        await handleSampleAudio(req, res, path);
      } else if (path === '/api/output') {
        await handleOutput(req, res);
      } else if (path === '/api/kits' && req.method === 'GET') {
        await handleGetKits(req, res);
      } else if (path === '/api/kits' && req.method === 'POST') {
        await handleSaveKit(req, res);
      } else if (path === '/api/kits/auto-generate' && req.method === 'POST') {
        await handleAutoGenerateKit(req, res);
      } else if (path.startsWith('/api/kits/') && req.method === 'DELETE') {
        await handleDeleteKit(req, res, path);
      } else if (path === '/api/remix' && req.method === 'POST') {
        await handleRemix(req, res);
      } else if (path === '/api/ai-status') {
        await handleAiStatus(req, res);
      } else if (path === '/api/ai-generate' && req.method === 'POST') {
        await handleAiGenerate(req, res);
      } else if (path === '/api/genre-presets') {
        sendJSON(res, { genres: PRESET_GENRES, presets: GENRE_TRACK_PRESETS });
      } else if (path === '/api/compose' && req.method === 'POST') {
        await handleCompose(req, res);
      } else if (path === '/api/stem-import' && req.method === 'POST') {
        await handleStemImport(req, res);
      } else if (path === '/api/arrangements') {
        await handleArrangements(req, res);
      } else if (path.startsWith('/api/output/') && req.method === 'DELETE') {
        await handleDeleteComposition(req, res, path);
      } else if (path.startsWith('/api/output/') && req.method === 'PATCH') {
        await handleRenameComposition(req, res, path);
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

async function handleCatalog(_req, res) {
  const catalog = await getCatalog();
  const summary = catalog.summary();

  sendJSON(res, {
    summary,
    samples: catalog.samples.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      key: s.key,
      bpm: s.bpm,
      tags: s.tags,
      duration: s.duration,
      source: s.source,
    })),
  });
}

async function handleSamples(_req, res, url) {
  const catalog = await getCatalog();
  const params = url.searchParams;
  let results = catalog.samples;

  const type = params.get('type');
  if (type) results = results.filter(s => s.type === type);

  const key = params.get('key');
  if (key) results = results.filter(s => s.key && (s.key === key || keysCompatible(s.key, key)));

  const bpmMin = params.get('bpmMin');
  const bpmMax = params.get('bpmMax');
  if (bpmMin || bpmMax) {
    results = results.filter(s => {
      if (!s.bpm) return false;
      if (bpmMin && s.bpm < parseInt(bpmMin)) return false;
      if (bpmMax && s.bpm > parseInt(bpmMax)) return false;
      return true;
    });
  }

  const tags = params.get('tags');
  if (tags) {
    const tagList = tags.split(',');
    results = results.filter(s => tagList.some(t => s.tags.includes(t)));
  }

  const search = params.get('search');
  if (search) {
    const searchLower = search.toLowerCase();
    results = results.filter(s => s.name.toLowerCase().includes(searchLower));
  }

  sendJSON(res, {
    total: results.length,
    samples: results.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      key: s.key,
      bpm: s.bpm,
      tags: s.tags,
      duration: s.duration,
      source: s.source,
      previewUrl: `/api/sample-audio/${s.id}`,
    })),
    filters: {
      types: catalog.getUniqueValues('type'),
      keys: catalog.getUniqueValues('key'),
      tags: catalog.getUniqueValues('tags'),
    },
  });
}

async function handleSampleAudio(_req, res, path) {
  const sampleId = decodeURIComponent(path.replace('/api/sample-audio/', ''));
  const catalog = await getCatalog();
  const sample = catalog.samples.find(s => s.id === sampleId);

  if (!sample || !sample.filePath) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Sample not found' }));
    return;
  }

  const ext = extname(sample.filePath).toLowerCase();

  if (ext === '.wav') {
    await streamFile(res, sample.filePath);
  } else if (ext === '.aif' || ext === '.aiff') {
    // Transcode AIFF to WAV for browser compatibility
    try {
      const buffer = await readFile(sample.filePath);
      const decoded = decodeAiff(buffer);
      const writer = new WavWriter(decoded.sampleRate, 1, 16);
      const wavBuffer = writer.encode(decoded.samples);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': wavBuffer.length,
      });
      res.end(wavBuffer);
    } catch (_err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to transcode AIFF' }));
    }
  } else {
    res.writeHead(415, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unsupported format' }));
  }
}

async function handleOutput(_req, res) {
  try {
    const files = await readdir(OUTPUT_DIR);
    const metadata = await loadMetadata();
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
            path: `/api/audio/${encodeURIComponent(base + '_stems')}/${encodeURIComponent(f)}`,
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
          customName: metadata[base] || null,
          audioUrl: `/api/audio/${encodeURIComponent(file)}`,
          stems,
          rppUrl: files.includes(`${base}.rpp`) ? `/api/download/${encodeURIComponent(base + '.rpp')}` : null,
          alsUrl: files.includes(`${base}.als`) ? `/api/download/${encodeURIComponent(base + '.als')}` : null,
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
  const catalog = await getCatalog();

  // Load kit if specified
  let kit = null;
  if (opts.kitId) {
    const kits = await loadKits(KITS_DIR);
    kit = kits.find(k => k.id === opts.kitId) || null;
  }

  // Compose
  const composer = new Composer({
    key: opts.key || pick(NOTE_NAMES),
    bpm: opts.bpm || pick([85, 90, 100, 110, 120, 128, 140]),
    genre: opts.genre || pick(['pop', 'lofi', 'edm', 'hiphop']),
    structure: opts.structure || 'simple',
    humanize: opts.humanize !== false,
    useMarkov: opts.useMarkov !== false,
    sampleSelections: opts.sampleSelections || {},
    kit,
    drift: opts.drift ?? 1.0,
    catalog,
  });

  await composer.resolveSamples();
  const arrangement = composer.compose();

  // Mix
  const mixer = new Mixer({
    sampleRate: arrangement.sampleRate,
    genre: composer.genre,
    trackEffects: opts.trackEffects || {},
    masterEffects: opts.masterEffects || {},
  });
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

  // Cache arrangement for remix
  compositionCache.set(filename, { arrangement, genre: composer.genre });
  if (compositionCache.size > 10) {
    const oldest = compositionCache.keys().next().value;
    compositionCache.delete(oldest);
  }

  invalidateCatalog();

  // Build resolved sample name map from composer
  const resolvedSamples = {};
  for (const [track, resolved] of Object.entries(composer._resolvedSamples)) {
    resolvedSamples[track] = resolved.sample.name;
  }

  sendJSON(res, {
    id: filename,
    genre: composer.genre,
    key: composer.key,
    bpm: composer.bpm,
    duration: result.duration,
    audioUrl: `/api/audio/${encodeURIComponent(filename + '.wav')}`,
    stems: stems.map(s => ({
      name: s.name,
      path: `/api/audio/${encodeURIComponent(filename + '_stems')}/${encodeURIComponent(basename(s.path))}`,
      sampleName: resolvedSamples[s.name] || null,
    })),
    rppUrl: `/api/download/${encodeURIComponent(filename + '.rpp')}`,
    alsUrl: `/api/download/${encodeURIComponent(filename + '.als')}`,
  });
}

async function handleAudio(_req, res, path) {
  const requested = decodeURIComponent(path.replace('/api/audio/', ''));
  const filePath = resolveSafePath(OUTPUT_DIR, requested);
  if (!filePath) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid path' }));
    return;
  }
  await streamFile(res, filePath);
}

async function handleDownload(_req, res, path) {
  const fileName = decodeURIComponent(path.replace('/api/download/', ''));
  const filePath = resolveSafePath(OUTPUT_DIR, fileName);
  if (!filePath) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid path' }));
    return;
  }

  // Use custom name from metadata if available
  const base = fileName.replace(/\.(wav|rpp|als)$/, '');
  const ext = extname(fileName);
  const metadata = await loadMetadata();
  const customName = metadata[base];
  const downloadName = customName ? `${customName}${ext}` : fileName;

  res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  await streamFile(res, filePath);
}

// Cached arrangement results (for stem import)
const cachedArrangements = [];

// Cached compositions for remix (last 10)
const compositionCache = new Map();

async function handleStemImport(req, res) {
  const body = await readBody(req);
  const opts = JSON.parse(body);

  if (!opts.directory) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'directory is required' }));
    return;
  }

  try {
    const { importStems } = await import('../stem-engine/stem-importer.js');
    const result = await importStems(opts.directory, {
      catalogDir: SAMPLES_DIR,
      sensitivity: opts.sensitivity || 0.5,
      exportFiles: true,
    });

    // Cache the arrangement result
    if (result.arrangement) {
      cachedArrangements.push({
        id: Date.now().toString(36),
        directory: opts.directory,
        created: new Date().toISOString(),
        ...result.arrangement,
      });
    }

    invalidateCatalog();

    sendJSON(res, {
      stems: result.slices.length,
      catalogEntries: result.catalogEntries,
      arrangement: result.arrangement,
    });
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
}

async function handleArrangements(_req, res) {
  sendJSON(res, { arrangements: cachedArrangements });
}

async function handleStatic(_req, res, path) {
  let filePath;
  if (path === '/' || path === '/index.html') {
    filePath = join(PUBLIC_DIR, 'index.html');
  } else {
    const requested = decodeURIComponent(path);
    filePath = resolveSafePath(PUBLIC_DIR, requested);
    if (!filePath) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Invalid path');
      return;
    }
  }

  await streamFile(res, filePath);
}

// ─── Kit handlers ──────────────────────────────────────────────

async function handleGetKits(_req, res) {
  const kits = await loadKits(KITS_DIR);
  sendJSON(res, { kits });
}

async function handleSaveKit(req, res) {
  const body = await readBody(req);
  const kit = JSON.parse(body);
  const saved = await saveKit(KITS_DIR, kit);
  sendJSON(res, saved);
}

async function handleDeleteKit(_req, res, path) {
  const kitId = decodeURIComponent(path.replace('/api/kits/', ''));
  const result = await deleteKit(KITS_DIR, kitId);
  sendJSON(res, { deleted: result });
}

async function handleAutoGenerateKit(req, res) {
  const body = await readBody(req);
  const opts = JSON.parse(body);

  const catalog = await getCatalog();
  const kit = autoGenerateKit(catalog, opts);
  const saved = await saveKit(KITS_DIR, kit);
  sendJSON(res, saved);
}

// ─── Remix handler ───────────────────────────────────────────

async function handleRemix(req, res) {
  const body = await readBody(req);
  const opts = JSON.parse(body);

  if (!opts.compositionId) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'compositionId is required' }));
    return;
  }

  const cached = compositionCache.get(opts.compositionId);
  if (!cached) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Composition not in cache. Only recent compositions can be remixed.' }));
    return;
  }

  const mixer = new Mixer({
    sampleRate: cached.arrangement.sampleRate,
    genre: cached.genre,
    trackEffects: opts.trackEffects || {},
    masterEffects: opts.masterEffects || {},
  });

  const audio = mixer.render(cached.arrangement);

  const remixId = `${opts.compositionId}_remix`;
  const mixPath = join(OUTPUT_DIR, `${remixId}.wav`);
  const result = await mixer.exportWav(audio, mixPath);

  sendJSON(res, {
    id: remixId,
    duration: result.duration,
    audioUrl: `/api/audio/${encodeURIComponent(remixId + '.wav')}`,
  });
}

// ─── Composition metadata (custom names) ─────────────────────

const METADATA_PATH = join(OUTPUT_DIR, 'metadata.json');

async function loadMetadata() {
  try {
    const data = await readFile(METADATA_PATH, 'utf-8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

async function saveMetadata(metadata) {
  await writeFile(METADATA_PATH, JSON.stringify(metadata, null, 2));
}

async function handleDeleteComposition(_req, res, path) {
  const id = decodeURIComponent(path.replace('/api/output/', ''));
  if (!id) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing composition ID' }));
    return;
  }

  const errors = [];

  // Delete main WAV
  try { await unlink(join(OUTPUT_DIR, `${id}.wav`)); } catch { errors.push('wav'); }

  // Delete stems directory
  try { await rm(join(OUTPUT_DIR, `${id}_stems`), { recursive: true }); } catch { errors.push('stems'); }

  // Delete DAW project files
  try { await unlink(join(OUTPUT_DIR, `${id}.rpp`)); } catch { errors.push('rpp'); }
  try { await unlink(join(OUTPUT_DIR, `${id}.als`)); } catch { errors.push('als'); }

  // Remove from metadata
  const metadata = await loadMetadata();
  if (metadata[id]) {
    delete metadata[id];
    await saveMetadata(metadata);
  }

  sendJSON(res, { deleted: id, warnings: errors.length > 0 ? errors : undefined });
}

async function handleRenameComposition(req, res, path) {
  const id = decodeURIComponent(path.replace('/api/output/', ''));
  if (!id) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing composition ID' }));
    return;
  }

  const body = await readBody(req);
  const opts = JSON.parse(body);

  if (!opts.name || typeof opts.name !== 'string') {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'name is required' }));
    return;
  }

  const metadata = await loadMetadata();
  metadata[id] = opts.name.trim();
  await saveMetadata(metadata);

  sendJSON(res, { id, name: metadata[id] });
}

// ─── AI Server proxy ─────────────────────────────────────────

async function handleAiStatus(_req, res) {
  const status = await checkAiServer();
  sendJSON(res, status);
}

async function handleAiGenerate(req, res) {
  const body = await readBody(req);
  const opts = JSON.parse(body);

  if (!opts.prompt) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'prompt is required' }));
    return;
  }

  // Check AI server availability first
  const status = await checkAiServer();
  if (!status.available) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'AI server is not available. Start it with: cd ai-sample-server && uvicorn server:app --port 8000' }));
    return;
  }

  try {
    const catalog = await getCatalog();
    const entry = await generateAndCatalog({
      prompt: opts.prompt,
      type: opts.type || 'one-shot',
      duration: opts.duration || 5,
      bpm: opts.bpm || undefined,
      key: opts.key || undefined,
      model: opts.model || 'stable-audio',
      sampleRate: opts.sampleRate || 44100,
    }, catalog, SAMPLES_DIR);

    invalidateCatalog();

    sendJSON(res, {
      entry,
      previewUrl: `/api/sample-audio/${entry.id}`,
    });
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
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
    const fileStat = await stat(filePath);
    const ext = extname(filePath);
    const mime = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': fileStat.size,
    });

    await new Promise((resolve, reject) => {
      const stream = createReadStream(filePath);
      stream.on('error', reject);
      stream.on('end', resolve);
      stream.pipe(res);
    });
  } catch (_err) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

function resolveSafePath(baseDir, requestedPath) {
  if (!requestedPath) return null;

  // Normalize leading slashes so join() keeps us under baseDir.
  const relative = requestedPath.replace(/^\/+/, '');
  const resolvedBase = join(baseDir);
  const resolvedPath = join(baseDir, relative);
  const normalizedBase = resolvedBase.endsWith('/') ? resolvedBase : `${resolvedBase}/`;
  const normalizedPath = resolvedPath.endsWith('/') ? resolvedPath : `${resolvedPath}`;

  if (normalizedPath === resolvedBase || normalizedPath.startsWith(normalizedBase)) {
    return resolvedPath;
  }
  return null;
}
