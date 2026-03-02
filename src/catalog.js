/**
 * Sample Catalog System
 *
 * Manages a catalog of audio samples with rich metadata for intelligent
 * querying by the composer. Supports both generated and imported samples.
 *
 * Metadata per sample:
 * - key: Musical key (e.g. 'C', 'F#')
 * - bpm: Tempo in beats per minute
 * - type: Instrument category (kick, snare, hihat, bass, synth, pad, arp, fx)
 * - tags: Array of descriptive tags (e.g. ['punchy', 'dark', 'analog'])
 * - duration: Length in seconds
 * - source: 'generated' or 'imported'
 * - filePath: Path to the WAV file on disk
 * - classification: 'one-shot' or 'loop'
 * - keyMode: 'major' or 'minor'
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { keysCompatible } from './utils/music-theory.js';

function inferClassification(tags = []) {
  if (tags.includes('one-shot')) return 'one-shot';
  if (tags.includes('loop')) return 'loop';
  return null;
}

function inferKeyMode(tags = []) {
  if (tags.includes('minor')) return 'minor';
  if (tags.includes('major')) return 'major';
  return null;
}

function normalizeLoadedSample(sample) {
  const normalized = { ...sample };
  let changed = false;

  if (Object.prototype.hasOwnProperty.call(normalized, 'audioData')) {
    delete normalized.audioData;
    changed = true;
  }

  if (!Array.isArray(normalized.tags)) {
    normalized.tags = [];
    changed = true;
  }

  if (!Object.prototype.hasOwnProperty.call(normalized, 'features')) {
    normalized.features = null;
    changed = true;
  }

  const inferredClassification = inferClassification(normalized.tags);
  if (!normalized.classification && inferredClassification) {
    normalized.classification = inferredClassification;
    changed = true;
  }

  const inferredMode = inferKeyMode(normalized.tags);
  if (!normalized.keyMode && inferredMode) {
    normalized.keyMode = inferredMode;
    changed = true;
  }

  return { normalized, changed };
}

function serializeSample(sample) {
  const serializable = { ...sample };
  delete serializable.audioData;
  return serializable;
}

export class SampleCatalog {
  constructor(catalogDir) {
    this.catalogDir = catalogDir;
    this.samples = [];
    this.indexPath = join(catalogDir, 'catalog.json');
    this.needsCompaction = false;
  }

  /**
   * Load catalog from disk.
   */
  async load() {
    try {
      const data = await readFile(this.indexPath, 'utf-8');
      const parsed = JSON.parse(data);
      const source = Array.isArray(parsed) ? parsed : [];
      let changed = false;
      this.samples = source.map((sample) => {
        const { normalized, changed: sampleChanged } = normalizeLoadedSample(sample);
        if (sampleChanged) changed = true;
        return normalized;
      });
      this.needsCompaction = changed;
    } catch {
      this.samples = [];
      this.needsCompaction = false;
    }
    return this;
  }

  /**
   * Save catalog to disk.
   */
  async save() {
    await mkdir(this.catalogDir, { recursive: true });
    const serializable = this.samples.map(serializeSample);
    await writeFile(this.indexPath, JSON.stringify(serializable, null, 2));
    this.needsCompaction = false;
  }

  /**
   * Add a sample to the catalog.
   */
  add(sample) {
    const tags = Array.isArray(sample.tags) ? sample.tags : [];
    const classification = sample.classification || inferClassification(tags);
    const keyMode = sample.keyMode || inferKeyMode(tags);
    const entry = {
      id: `${sample.type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: sample.name || `${sample.type}_${sample.key || 'none'}_${sample.bpm || 0}`,
      key: sample.key || null,
      bpm: sample.bpm || null,
      type: sample.type,           // kick, snare, hihat, clap, bass, synth, pad, arp, fx
      tags,
      duration: sample.duration,
      source: sample.source || 'generated',
      filePath: sample.filePath,
      features: sample.features || null, // Audio features (~25 dimensions)
      classification: classification || null,
      keyMode: keyMode || null,
      keyConfidence: sample.keyConfidence ?? null,
      bpmConfidence: sample.bpmConfidence ?? null,
      createdAt: new Date().toISOString(),
    };

    this.samples.push(entry);
    return entry;
  }

  /**
   * Update a sample's features by ID.
   * @param {string} id
   * @param {Object} features
   */
  updateFeatures(id, features) {
    const sample = this.samples.find(s => s.id === id);
    if (sample) {
      sample.features = features;
    }
  }

  /**
   * Query samples by criteria.
   * All criteria are optional - only specified ones filter results.
   */
  query({ type, key, bpm, bpmRange, tags, source } = {}) {
    return this.samples.filter(s => {
      if (type && s.type !== type) return false;
      if (key && s.key && !keysCompatible(s.key, key)) return false;
      if (bpm && s.bpm) {
        const range = bpmRange || 5;
        if (Math.abs(s.bpm - bpm) > range) return false;
      }
      if (tags && tags.length > 0) {
        if (!tags.some(t => s.tags.includes(t))) return false;
      }
      if (source && s.source !== source) return false;
      return true;
    });
  }

  /**
   * Get all unique values for a metadata field.
   */
  getUniqueValues(field) {
    const values = new Set();
    for (const s of this.samples) {
      if (s[field] !== null && s[field] !== undefined) {
        if (Array.isArray(s[field])) {
          s[field].forEach(v => values.add(v));
        } else {
          values.add(s[field]);
        }
      }
    }
    return [...values].sort();
  }

  /**
   * Get a summary of the catalog contents.
   */
  summary() {
    const types = {};
    const keys = {};
    const bpms = new Set();

    for (const s of this.samples) {
      types[s.type] = (types[s.type] || 0) + 1;
      if (s.key) keys[s.key] = (keys[s.key] || 0) + 1;
      if (s.bpm) bpms.add(s.bpm);
    }

    return {
      totalSamples: this.samples.length,
      byType: types,
      byKey: keys,
      bpmValues: [...bpms].sort((a, b) => a - b),
    };
  }

  /**
   * Check if a file is already in the catalog by its path.
   * @param {string} filePath
   * @returns {boolean}
   */
  hasFile(filePath) {
    return this.samples.some(s => s.filePath === filePath);
  }

  /**
   * Remove all samples from a given source (e.g., for re-import).
   * @param {string} source
   * @returns {number} Number of samples removed
   */
  removeBySource(source) {
    const before = this.samples.length;
    this.samples = this.samples.filter(s => s.source !== source);
    return before - this.samples.length;
  }

  /**
   * Find the best matching sample for given criteria.
   * Returns the closest match even if not perfect.
   */
  findBest({ type, key, bpm, tags = [] }) {
    const candidates = this.samples.filter(s => s.type === type);
    if (candidates.length === 0) return null;

    // Score each candidate
    const scored = candidates.map(s => {
      let score = 0;

      // Key compatibility
      if (key && s.key) {
        if (s.key === key) score += 10;
        else if (keysCompatible(s.key, key)) score += 5;
      }

      // BPM proximity
      if (bpm && s.bpm) {
        const bpmDiff = Math.abs(s.bpm - bpm);
        if (bpmDiff === 0) score += 10;
        else if (bpmDiff <= 5) score += 7;
        else if (bpmDiff <= 10) score += 3;
      }

      // Tag matches
      for (const tag of tags) {
        if (s.tags.includes(tag)) score += 2;
      }

      return { sample: s, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.sample || null;
  }
}
