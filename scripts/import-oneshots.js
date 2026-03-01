/**
 * Carefully scan samples directory and import only verified one-shots.
 * Uses audio analysis (duration, transient count) to verify, not just filenames.
 */
import { readFileSync, readdirSync, statSync, cpSync, mkdirSync, existsSync } from 'fs';
import { join, basename, relative } from 'path';
import { decodeWav } from '../src/utils/wav-reader.js';

const SAMPLES_DIR = '/Users/brian/bcrumrin@gmail.com - Google Drive/My Drive/Music/Samples';
const STAGING_DIR = '/tmp/oneshot-import';
const SAMPLE_RATE = 44100; // default fallback
const MAX_ONESHOT_DURATION = 8; // seconds — anything longer is suspicious
const MAX_TRANSIENTS = 4; // true one-shots have few transients

// ─── Directories to scan (known one-shot locations) ─────────────

const ONESHOT_DIRS = [
  // Explicit One_Shot directories
  'One_Shot/Bass',
  'Risers/One_Shot/Fx',
  'Premium Sigilkore/One_Shot/Drums',
  'Premium Sigilkore/One_Shot/Fx',
  'Premium Sigilkore/One_Shot/Synth',
  'Premium Sigilkore/One_Shot/Bass',
  'Premium Trip-Hop/One_Shot/Strings',
  'Premium Trip-Hop/One_Shot/Drums',
  'Premium Trip-Hop/One_Shot/Vocals',
  'Premium Afrofuturism/One_Shot/Bass',
  // Drum rack directories (individual hits)
  '90s Hip-Hop Drum Rack',
  'Berlin Techno Drum Rack',
  'Detroit House Drum Rack',
  'Trap Drum Rack',
];

// Skip these (duplicates of One_Shot/Bass/)
const SKIP_DIRS = [
  'Premium Trap 808/One_Shot/Bass', // exact duplicate of One_Shot/Bass
];

// ─── Audio Analysis ─────────────────────────────────────────────

function countTransients(buffer, sr) {
  const windowMs = 10;
  const threshold = 0.12;
  const windowSize = Math.floor(sr * windowMs / 1000);
  let prevRms = 0;
  let transients = 0;
  let cooldown = 0;
  for (let i = 0; i < buffer.length; i += windowSize) {
    const end = Math.min(i + windowSize, buffer.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += buffer[j] * buffer[j];
    const winRms = Math.sqrt(sum / (end - i));
    if (cooldown <= 0 && winRms > threshold && winRms > prevRms * 2.5) {
      transients++;
      cooldown = 5;
    }
    prevRms = winRms;
    if (cooldown > 0) cooldown--;
  }
  return transients;
}

function rms(buffer) {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

function peakAmp(buffer) {
  let max = 0;
  for (let i = 0; i < buffer.length; i++) {
    const a = Math.abs(buffer[i]);
    if (a > max) max = a;
  }
  return max;
}

// ─── Categorization ─────────────────────────────────────────────

function categorize(filePath, dirHint) {
  const name = basename(filePath).toLowerCase();
  const dir = dirHint.toLowerCase();

  // Type from directory structure
  if (dir.includes('/bass') || dir.includes('808')) return { type: 'bass', subtype: '808' };
  if (dir.includes('/drums') || dir.includes('drum rack')) {
    if (name.includes('kick') || name.includes('_bd') || name.includes('_bd_')) return { type: 'drums', subtype: 'kick' };
    if (name.includes('snare') || name.includes('_sd') || name.includes('snr')) return { type: 'drums', subtype: 'snare' };
    if (name.includes('hihat') || name.includes('hi_hat') || name.includes('hi-hat') || name.includes('hh_') || name.includes('_hh')) return { type: 'drums', subtype: 'hihat' };
    if (name.includes('clap') || name.includes('_cp')) return { type: 'drums', subtype: 'clap' };
    if (name.includes('ride')) return { type: 'drums', subtype: 'ride' };
    if (name.includes('crash') || name.includes('cymbal')) return { type: 'drums', subtype: 'crash' };
    if (name.includes('perc') || name.includes('shaker') || name.includes('tamb')) return { type: 'drums', subtype: 'perc' };
    if (name.includes('tom')) return { type: 'drums', subtype: 'tom' };
    if (name.includes('rim')) return { type: 'drums', subtype: 'rim' };
    if (name.includes('open')) return { type: 'drums', subtype: 'openhat' };
    if (name.includes('closed')) return { type: 'drums', subtype: 'closedhat' };
    return { type: 'drums', subtype: 'perc' };
  }
  if (dir.includes('/fx') || dir.includes('riser')) return { type: 'fx', subtype: 'riser' };
  if (dir.includes('/synth') || name.includes('pluck')) return { type: 'synth', subtype: 'pluck' };
  if (dir.includes('/strings') || name.includes('string') || name.includes('violin') || name.includes('cello')) return { type: 'synth', subtype: 'strings' };
  if (dir.includes('/vocals') || name.includes('vocal')) return { type: 'vocals', subtype: 'vocal' };

  return { type: 'synth', subtype: 'misc' };
}

function extractKey(filename) {
  // Try to find key in filename
  const keyMatch = filename.match(/[_\s-](?:key)?([A-G][#b]?)(?:m(?:in|aj)?)?[_\s.-]/i);
  if (keyMatch) {
    let key = keyMatch[1].charAt(0).toUpperCase() + keyMatch[1].slice(1);
    const isMinor = /m(?:in)?/i.test(filename.slice(filename.indexOf(keyMatch[1])));
    return { key, scale: isMinor ? 'minor' : 'major' };
  }
  // Try at end of filename before extension
  const endMatch = filename.match(/[_\s-]([A-G][#b]?)(?:m(?:in|aj)?)?\.wav$/i);
  if (endMatch) {
    let key = endMatch[1].charAt(0).toUpperCase() + endMatch[1].slice(1);
    const isMinor = /m(?:in)?/i.test(filename.slice(filename.indexOf(endMatch[1])));
    return { key, scale: isMinor ? 'minor' : 'major' };
  }
  return null;
}

// ─── Main ───────────────────────────────────────────────────────

// Clean staging dir
if (existsSync(STAGING_DIR)) {
  const old = readdirSync(STAGING_DIR);
  for (const f of old) {
    try { statSync(join(STAGING_DIR, f)); } catch { continue; }
  }
}
mkdirSync(STAGING_DIR, { recursive: true });

const results = { imported: [], skipped: [], failed: [] };

for (const dir of ONESHOT_DIRS) {
  if (SKIP_DIRS.includes(dir)) {
    console.log(`⊘ Skipping duplicate: ${dir}`);
    continue;
  }

  const fullDir = join(SAMPLES_DIR, dir);
  if (!existsSync(fullDir)) {
    console.log(`⚠ Directory not found: ${dir}`);
    continue;
  }

  const files = readdirSync(fullDir).filter(f => f.endsWith('.wav'));
  console.log(`\n━━━ ${dir} (${files.length} files) ━━━`);

  for (const file of files) {
    const filePath = join(fullDir, file);
    try {
      const buf = readFileSync(filePath);
      const decoded = decodeWav(buf);
      const audio = decoded.samples;
      const sr = decoded.sampleRate || SAMPLE_RATE;
      const duration = audio.length / sr;
      const transients = countTransients(audio, sr);
      const rmsVal = rms(audio);
      const peak = peakAmp(audio);
      const { type, subtype } = categorize(file, dir);
      const keyInfo = extractKey(file);

      // Verify it's a one-shot
      const isOneShot = duration <= MAX_ONESHOT_DURATION && transients <= MAX_TRANSIENTS;

      // Special case: risers/fx can be longer
      const isFx = type === 'fx';
      const fxOk = isFx && duration <= 15;

      // Special case: string textures can be longer
      const isTexture = subtype === 'strings';
      const textureOk = isTexture && duration <= 12;

      if (!isOneShot && !fxOk && !textureOk) {
        console.log(`  ✗ ${file} — LOOP (dur=${duration.toFixed(1)}s, hits=${transients})`);
        results.skipped.push({ file, dir, duration, transients, reason: 'loop' });
        continue;
      }

      if (rmsVal < 0.001) {
        console.log(`  ✗ ${file} — SILENT (rms=${rmsVal.toFixed(4)})`);
        results.skipped.push({ file, dir, rmsVal, reason: 'silent' });
        continue;
      }

      // Build a clean filename for import
      const cleanName = file
        .replace(/\.wav$/i, '')
        .replace(/\s+/g, '_')
        .replace(/[^a-zA-Z0-9_#-]/g, '')
        .substring(0, 80);

      const destName = `${cleanName}.wav`;
      cpSync(filePath, join(STAGING_DIR, destName));

      console.log(`  ★ ${file} → ${type}/${subtype} (dur=${duration.toFixed(1)}s, hits=${transients}, rms=${rmsVal.toFixed(3)}, peak=${peak.toFixed(2)}${keyInfo ? ', key=' + keyInfo.key : ''})`);

      results.imported.push({
        file: destName,
        originalFile: file,
        dir,
        type,
        subtype,
        duration,
        transients,
        rms: rmsVal,
        peak,
        key: keyInfo,
      });

    } catch (e) {
      console.log(`  ⚠ Error: ${file} — ${e.message}`);
      results.failed.push({ file, dir, error: e.message });
    }
  }
}

// ─── Summary ────────────────────────────────────────────────────

console.log('\n════════════════════════════════════════════════');
console.log('IMPORT SUMMARY');
console.log('════════════════════════════════════════════════\n');

console.log(`Imported: ${results.imported.length}`);
console.log(`Skipped:  ${results.skipped.length}`);
console.log(`Failed:   ${results.failed.length}`);

// Type breakdown
const byType = {};
for (const r of results.imported) {
  const key = `${r.type}/${r.subtype}`;
  byType[key] = (byType[key] || 0) + 1;
}
console.log('\nBy type:');
for (const [type, count] of Object.entries(byType).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${type}: ${count}`);
}

if (results.skipped.length > 0) {
  console.log('\nSkipped files:');
  for (const s of results.skipped) {
    console.log(`  ${s.file} — ${s.reason} (${s.duration ? `dur=${s.duration.toFixed(1)}s` : `rms=${s.rmsVal?.toFixed(4)}`}${s.transients ? `, hits=${s.transients}` : ''})`);
  }
}

console.log(`\nStaged to: ${STAGING_DIR}/`);
console.log('Run `node src/index.js import /tmp/oneshot-import` to import to catalog.');
