/**
 * Filename metadata parser — extracts BPM, key, instrument type, and tags
 * from sample filenames and directory structure.
 *
 * Handles common naming conventions:
 *   _129bpm, _Am, _Fmin, KeyG, _Cmaj, BPM120
 *   /Bass/, /Drums/, /Loop/, /One_Shot/
 */

import { normalizeNoteName } from '../utils/music-theory.js';

// BPM patterns (case-insensitive)
const BPM_PATTERNS = [
  /[_\-\s](\d{2,3})\s*bpm/i,           // _129bpm, _129 BPM
  /bpm[_\-\s]*(\d{2,3})/i,             // BPM120, BPM_120
  /(\d{2,3})[_\-\s]*bpm/i,             // 120bpm, 120_bpm
  /[_\-\s]tempo(\d{2,3})/i,            // _tempo120
];

// Key patterns — note name + optional sharp/flat + optional mode
const KEY_PATTERNS = [
  // Explicit key markers: KeyG, Key_Am, key=Cmaj
  /key[_\-\s=]*([A-G][#b]?)\s*(min(?:or)?|maj(?:or)?|m(?:aj)?)?/i,

  // Standalone note+mode: _Am_, _Fmin_, _Cmaj_, _Bbm_
  /[_\-\s]([A-G][#b]?)\s*(min(?:or)?|maj(?:or)?|m)\b/i,

  // Note with explicit minor/major suffix at end or separated: _Am, _Gmaj
  /[_\-\s]([A-G][#b]?)(min(?:or)?|maj(?:or)?|m)(?:[_\-\s.]|$)/i,

  // Just a note name between delimiters (less certain, major assumed): _G_, _Bb_
  /[_\-\s]([A-G][#b]?)(?=[_\-\s.]|$)/,
];

// Instrument type mapping from directory/filename keywords
const TYPE_KEYWORDS = {
  kick: ['kick', 'bd', 'bassdrum'],
  snare: ['snare', 'sd', 'snr'],
  hihat: ['hihat', 'hi-hat', 'hh', 'hat', 'hi_hat'],
  clap: ['clap', 'cp'],
  cymbal: ['cymbal', 'crash', 'ride'],
  percussion: ['perc', 'percussion', 'shaker', 'tambourine', 'conga', 'bongo', 'rim', 'tom'],
  drums: ['drum', 'drums', 'break', 'groove', 'beat', 'top'],
  bass: ['bass', '808', 'sub'],
  synth: ['synth', 'lead', 'pluck', 'stab', 'arp'],
  pad: ['pad', 'atmosphere', 'atmos', 'ambient', 'texture', 'drone'],
  keys: ['piano', 'keys', 'organ', 'rhodes', 'wurlitzer', 'electric_piano', 'ep'],
  guitar: ['guitar', 'gtr', 'acoustic_guitar', 'electric_guitar'],
  strings: ['strings', 'violin', 'cello', 'viola', 'orchestral', 'orch'],
  vocal: ['vocal', 'vox', 'voice', 'acapella', 'singing', 'choir'],
  fx: ['fx', 'sfx', 'riser', 'sweep', 'impact', 'noise', 'whoosh', 'downlifter', 'uplifter', 'transition'],
};

// Tag keywords found in filenames
const TAG_KEYWORDS = [
  'dark', 'bright', 'warm', 'cold', 'dirty', 'clean', 'distorted', 'filtered',
  'wet', 'dry', 'reverb', 'delay', 'chorus', 'detuned',
  'hard', 'soft', 'heavy', 'light', 'aggressive', 'smooth', 'chill',
  'analog', 'digital', 'vintage', 'modern', 'lofi', 'lo-fi',
  'stack', 'layer', 'processed', 'raw',
  'mono', 'stereo', 'wide',
  'major', 'minor',
];

/**
 * Parse metadata from a sample filename and its directory path.
 * @param {string} filePath - Full path to the sample file
 * @returns {{ bpm: number|null, key: string|null, mode: string|null, type: string|null, tags: string[], name: string }}
 */
export function parseFilename(filePath) {
  // Get filename without extension and the full path for directory analysis
  const parts = filePath.replace(/\\/g, '/').split('/');
  const filename = parts[parts.length - 1];
  const nameNoExt = filename.replace(/\.(wav|aif|aiff|mp3|flac|ogg)$/i, '');
  const fullPathLower = filePath.toLowerCase();

  const result = {
    bpm: null,
    key: null,
    mode: null,
    type: null,
    tags: [],
    name: nameNoExt,
  };

  // Extract BPM
  for (const pattern of BPM_PATTERNS) {
    const match = nameNoExt.match(pattern);
    if (match) {
      const bpm = parseInt(match[1]);
      if (bpm >= 40 && bpm <= 300) {
        result.bpm = bpm;
        break;
      }
    }
  }

  // Extract key
  for (const pattern of KEY_PATTERNS) {
    const match = nameNoExt.match(pattern);
    if (match) {
      const rawNote = match[1];
      const rawMode = match[2] || '';
      result.key = normalizeNoteName(rawNote);

      if (/^min/i.test(rawMode) || rawMode === 'm') {
        result.mode = 'minor';
      } else if (/^maj/i.test(rawMode)) {
        result.mode = 'major';
      }
      break;
    }
  }

  // Detect instrument type from filename and directory path
  const searchText = fullPathLower.replace(/[_-]/g, ' ');

  for (const [type, keywords] of Object.entries(TYPE_KEYWORDS)) {
    for (const keyword of keywords) {
      // Check as whole word in directory names or filename
      const regex = new RegExp(`(?:^|[/\\s])${keyword}(?:[/\\s]|$)`, 'i');
      if (regex.test(searchText)) {
        result.type = type;
        break;
      }
    }
    if (result.type) break;
  }

  // Detect classification from path
  if (/[/\\](?:one[_\-\s]?shots?|oneshots?)[/\\]/i.test(filePath)) {
    result.tags.push('one-shot');
  } else if (/[/\\](?:loops?)[/\\]/i.test(filePath)) {
    result.tags.push('loop');
  }

  // Extract tags from filename
  const filenameLower = nameNoExt.toLowerCase().replace(/[_-]/g, ' ');
  for (const tag of TAG_KEYWORDS) {
    if (filenameLower.includes(tag.toLowerCase())) {
      if (!result.tags.includes(tag)) {
        result.tags.push(tag);
      }
    }
  }

  return result;
}
