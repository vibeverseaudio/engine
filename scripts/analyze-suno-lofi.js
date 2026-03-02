/**
 * Analyze Suno lo-fi one-shots: detect duplicates, pick best from each prompt group.
 */
import { readFileSync, readdirSync } from 'fs';
import { join, basename } from 'path';
import { decodeWav } from '../src/utils/wav-reader.js';
import { extractFeatures } from '../src/analysis/audio-features.js';
import { detectKey } from '../src/analysis/key-detector.js';
import { detectBpm } from '../src/analysis/bpm-detector.js';

const SUNO_DIR = '/Users/brian/bcrumrin@gmail.com - Google Drive/My Drive/Music/Samples/Suno/LoFi';
const SAMPLE_RATE = 44100;

// ─── Helpers ─────────────────────────────────────────────────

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

/** Check for silence at start (latency) */
function silenceAtStart(buffer, threshold = 0.01, sr = SAMPLE_RATE) {
  for (let i = 0; i < buffer.length; i++) {
    if (Math.abs(buffer[i]) > threshold) return i / sr;
  }
  return buffer.length / sr;
}

/** Check if sample has multiple hits (repeated transients) */
function countTransients(buffer, windowMs = 10, threshold = 0.15, sr = SAMPLE_RATE) {
  const windowSize = Math.floor(sr * windowMs / 1000);
  let prevRms = 0;
  let transients = 0;
  let cooldown = 0;
  for (let i = 0; i < buffer.length; i += windowSize) {
    const end = Math.min(i + windowSize, buffer.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += buffer[j] * buffer[j];
    const winRms = Math.sqrt(sum / (end - i));
    if (cooldown <= 0 && winRms > threshold && winRms > prevRms * 3) {
      transients++;
      cooldown = 5; // skip 5 windows after a transient
    }
    prevRms = winRms;
    if (cooldown > 0) cooldown--;
  }
  return transients;
}

/** Extract prompt name from filename (strip UUID suffix) */
function getPromptName(filename) {
  return filename.replace(/-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.wav$/, '');
}

/** Short friendly name from prompt */
function shortName(prompt) {
  return prompt
    .replace('Gnomes-', '')
    .replace(/_/g, ' ')
    .replace(/,.*$/, '')
    .trim()
    .substring(0, 50);
}

// ─── Main Analysis ───────────────────────────────────────────

const files = readdirSync(SUNO_DIR).filter(f => f.endsWith('.wav')).sort();
console.log(`Found ${files.length} WAV files\n`);

// Group by prompt
const groups = {};
for (const file of files) {
  const prompt = getPromptName(file);
  if (!groups[prompt]) groups[prompt] = [];
  groups[prompt].push(file);
}

console.log(`${Object.keys(groups).length} unique prompts:\n`);

// Parse metadata from txt files for key/tempo
function getMetadata(wavFile) {
  const txtFile = wavFile + '.txt';
  try {
    const txt = readFileSync(join(SUNO_DIR, txtFile), 'utf-8');
    const keyMatch = txt.match(/key:\s*([A-G][#b]?m?)/i);
    const tempoMatch = txt.match(/tempo:\s*(\d+)/i);
    return {
      key: keyMatch ? keyMatch[1] : null,
      tempo: tempoMatch ? parseInt(tempoMatch[1]) : null,
    };
  } catch {
    return { key: null, tempo: null };
  }
}

// Analyze each group
const results = [];

for (const [prompt, wavFiles] of Object.entries(groups)) {
  const name = shortName(prompt);
  const meta = getMetadata(wavFiles[0]);
  console.log(`━━━ ${name} (${wavFiles.length} variants) ━━━`);
  if (meta.key || meta.tempo) {
    console.log(`  Suno metadata: key=${meta.key || '?'}, tempo=${meta.tempo || '?'}`);
  }

  const analyses = [];

  for (const file of wavFiles) {
    try {
      const buf = readFileSync(join(SUNO_DIR, file));
      const decoded = decodeWav(buf);
      const audio = decoded.samples;
      const fileSampleRate = decoded.sampleRate || SAMPLE_RATE;
      const duration = audio.length / fileSampleRate;
      const rmsVal = rms(audio);
      const peakVal = peakAmp(audio);
      const silenceStart = silenceAtStart(audio, 0.01, fileSampleRate);
      const transients = countTransients(audio, 10, 0.15, fileSampleRate);

      // Key detection
      let detectedKey = null;
      try {
        const keyResult = detectKey(audio, fileSampleRate);
        detectedKey = keyResult;
      } catch { /* ignore */ }

      // Quick spectral centroid estimate
      let spectralBright = 0;
      const windowSize = 2048;
      if (audio.length > windowSize) {
        const mid = Math.floor(audio.length / 2);
        let weightedSum = 0, totalMag = 0;
        for (let i = 0; i < windowSize; i++) {
          const mag = Math.abs(audio[mid + i] || 0);
          weightedSum += i * mag;
          totalMag += mag;
        }
        spectralBright = totalMag > 0 ? weightedSum / totalMag : 0;
      }

      const uuid = file.match(/-([0-9a-f]{8}-[0-9a-f]{4})/)?.[1] || file.slice(-12);

      analyses.push({
        file,
        uuid,
        duration,
        rms: rmsVal,
        peak: peakVal,
        silenceStart,
        transients,
        detectedKey,
        spectralBright,
      });
    } catch (e) {
      console.log(`  ⚠ Error loading ${file}: ${e.message}`);
    }
  }

  // Sort by quality score: prefer loud, clean attack, single transient
  analyses.sort((a, b) => {
    // Penalize long silence at start
    const silencePenaltyA = a.silenceStart > 0.05 ? -0.3 : 0;
    const silencePenaltyB = b.silenceStart > 0.05 ? -0.3 : 0;
    // Prefer single-transient (true one-shot) over multi-hit
    const transientPenaltyA = a.transients > 2 ? -0.2 : 0;
    const transientPenaltyB = b.transients > 2 ? -0.2 : 0;
    // Prefer good peak level (not too quiet, not clipping)
    const peakScoreA = a.peak > 0.01 && a.peak < 0.99 ? 0.2 : 0;
    const peakScoreB = b.peak > 0.01 && b.peak < 0.99 ? 0.2 : 0;

    const scoreA = a.rms + silencePenaltyA + transientPenaltyA + peakScoreA;
    const scoreB = b.rms + silencePenaltyB + transientPenaltyB + peakScoreB;
    return scoreB - scoreA;
  });

  // Print summary
  for (let i = 0; i < analyses.length; i++) {
    const a = analyses[i];
    const rank = i === 0 ? '★' : ' ';
    const keyStr = a.detectedKey ? `${a.detectedKey.key} (${(a.detectedKey.confidence * 100).toFixed(0)}%)` : '?';
    console.log(`  ${rank} ${a.uuid}  dur=${a.duration.toFixed(1)}s  rms=${a.rms.toFixed(3)}  peak=${a.peak.toFixed(2)}  silence=${(a.silenceStart * 1000).toFixed(0)}ms  hits=${a.transients}  key=${keyStr}`);
  }

  results.push({
    prompt: name,
    meta,
    best: analyses[0],
    variants: analyses.length,
    analyses,
  });
  console.log('');
}

// ─── Summary ─────────────────────────────────────────────────

console.log('\n════════════════════════════════════════════════');
console.log('RECOMMENDED PICKS (best from each prompt group):');
console.log('════════════════════════════════════════════════\n');

for (const r of results) {
  const b = r.best;
  const keyStr = b.detectedKey ? b.detectedKey.key : (r.meta.key || '?');
  console.log(`  ${r.prompt}`);
  console.log(`    File: ...${b.uuid}.wav`);
  console.log(`    Duration: ${b.duration.toFixed(1)}s | Peak: ${b.peak.toFixed(2)} | RMS: ${b.rms.toFixed(3)} | Key: ${keyStr} | Hits: ${b.transients}`);
  console.log('');
}

console.log(`Total: ${files.length} files → ${results.length} unique samples recommended`);
