/**
 * Reaper Project (.rpp) Generator
 *
 * Generates valid Reaper project files from arrangements.
 * RPP is a plain-text format that Reaper parses directly.
 *
 * Each stem gets its own track with:
 * - Proper routing and pan
 * - Media items referencing the stem WAV files
 * - Track color coding by instrument type
 */

import { writeFile, mkdir } from 'fs/promises';
import { dirname, relative, resolve } from 'path';

// Track colors (Reaper uses native OS color format: 0x01BBGGRR)
const TRACK_COLORS = {
  kick:   0x01003CFF,  // Red
  snare:  0x010050FF,  // Orange-red
  clap:   0x010080FF,  // Orange
  hihat:  0x0100C8FF,  // Yellow-orange
  bass:   0x01FF6600,  // Blue
  chords: 0x01FFAA00,  // Light blue
  melody: 0x0100FF80,  // Green
  arp:    0x01FF00FF,  // Magenta
  pad:    0x01CCAA00,  // Teal
};

// Default volume/pan per instrument for DAW mixing
const TRACK_DEFAULTS = {
  kick:   { vol: 0.85, pan: 0.0 },
  snare:  { vol: 0.75, pan: 0.0 },
  clap:   { vol: 0.65, pan: 0.0 },
  hihat:  { vol: 0.50, pan: 0.25 },
  bass:   { vol: 0.80, pan: 0.0 },
  chords: { vol: 0.45, pan: -0.15 },
  melody: { vol: 0.55, pan: 0.20 },
  arp:    { vol: 0.40, pan: -0.25 },
  pad:    { vol: 0.40, pan: 0.0 },
};

/**
 * Generate a Reaper project file (.rpp) from stems.
 *
 * @param {Object} opts
 * @param {string} opts.projectPath - Output .rpp file path
 * @param {Array<{name: string, path: string}>} opts.stems - Stem file info
 * @param {number} opts.bpm - Project tempo
 * @param {number} opts.sampleRate - Audio sample rate
 * @param {number} opts.duration - Total duration in seconds
 * @param {string} opts.key - Musical key
 * @param {string} opts.genre - Genre name
 */
export async function generateReaperProject(opts) {
  const {
    projectPath,
    stems,
    bpm = 120,
    sampleRate = 44100,
    duration = 30,
    key = 'C',
    genre = 'unknown',
  } = opts;

  await mkdir(dirname(projectPath), { recursive: true });

  const projectDir = dirname(resolve(projectPath));
  const lines = [];

  lines.push('<REAPER_PROJECT 0.1 "7.0" 1718000000');
  lines.push(`  RIPPLE 0`);
  lines.push(`  GROUPOVERRIDE 0 0 0`);
  lines.push(`  AUTOXFADE 1`);
  lines.push(`  ENVATTACH 1`);
  lines.push(`  POOLEDENVATTACH 0`);
  lines.push(`  MIXERUIFLAGS 11 48`);
  lines.push(`  PEAKGAIN 1`);
  lines.push(`  FEEDBACK 0`);
  lines.push(`  PANLAW 1`);
  lines.push(`  PROJOFFS 0 0 0`);
  lines.push(`  MAXPROJLEN 0 600`);
  lines.push(`  GRID 3199 8 1 8 1 0 0 0`);
  lines.push(`  TIMEMODE 1 5 -1 30 0 0 -1`);
  lines.push(`  VIDEO_CONFIG 0 0 256`);
  lines.push(`  PANMODE 6`);
  lines.push(`  CURSOR 0`);
  lines.push(`  ZOOM 100 0 0`);
  lines.push(`  VZOOMEX 6 0`);
  lines.push(`  USE_REC_CFG 0`);
  lines.push(`  RECMODE 1`);
  lines.push(`  SMPTESYNC 0 30 100 40 1000 300 0 0 1 0 0`);
  lines.push(`  LOOP 0`);
  lines.push(`  LOOPGRAN 0 4`);
  lines.push(`  RECORD_PATH "" ""`);
  lines.push(`  <RECORD_CFG`);
  lines.push(`  >`);
  lines.push(`  <APPLYFX_CFG`);
  lines.push(`  >`);
  lines.push(`  RENDER_FILE ""`);
  lines.push(`  RENDER_PATTERN ""`);
  lines.push(`  RENDER_FMT 0 2 0`);
  lines.push(`  RENDER_1X 0`);
  lines.push(`  RENDER_RANGE 1 0 0 18 1000`);
  lines.push(`  RENDER_RESAMPLE 3 0 1`);
  lines.push(`  RENDER_ADDTOPROJ 0`);
  lines.push(`  RENDER_STEMS 0`);
  lines.push(`  RENDER_DITHER 0`);
  lines.push(`  TIMELOCKMODE 1`);
  lines.push(`  TEMPOENVLOCKMODE 1`);
  lines.push(`  ITEMMIX 1`);
  lines.push(`  DEFPITCHMODE 589824 0`);
  lines.push(`  TAKELANE 1`);
  lines.push(`  SAMPLERATE ${sampleRate} 0 0`);

  // Tempo map
  lines.push(`  <TEMPOENVEX`);
  lines.push(`    PT 0 ${bpm} 1 0 1 0 1`);
  lines.push(`  >`);

  // Notes section with composition metadata
  lines.push(`  <NOTES 0 2`);
  lines.push(`    |AI Music Samples - Auto-Generated Project`);
  lines.push(`    |Key: ${key} | BPM: ${bpm} | Genre: ${genre}`);
  lines.push(`    |Generated: ${new Date().toISOString()}`);
  lines.push(`    |`);
  lines.push(`    |Stems are pre-routed with suggested levels.`);
  lines.push(`    |Adjust to taste!`);
  lines.push(`  >`);

  // Master track
  lines.push(`  <MASTERPLAYSPEEDENV`);
  lines.push(`    ACT 0`);
  lines.push(`    VIS 0 1 1`);
  lines.push(`    LANEHEIGHT 0 0`);
  lines.push(`    ARM 0`);
  lines.push(`    DEFSHAPE 0 -1 -1`);
  lines.push(`  >`);
  lines.push(`  MASTER_SEL 0`);

  // Generate a track for each stem
  for (let i = 0; i < stems.length; i++) {
    const stem = stems[i];
    const trackName = stem.name.charAt(0).toUpperCase() + stem.name.slice(1);
    const defaults = TRACK_DEFAULTS[stem.name] || { vol: 0.5, pan: 0.0 };
    const color = TRACK_COLORS[stem.name] || 0x01808080;

    // Compute relative path from project file to stem
    const stemAbsPath = resolve(stem.path);
    const stemRelPath = relative(projectDir, stemAbsPath).replace(/\\/g, '/');

    lines.push(`  <TRACK {${generateGUID()}}`);
    lines.push(`    NAME "${trackName}"`);
    lines.push(`    PEAKCOL ${color}`);
    lines.push(`    BEAT -1`);
    lines.push(`    AUTOMODE 0`);
    lines.push(`    VOLPAN ${defaults.vol.toFixed(8)} ${defaults.pan.toFixed(8)} -1 -1 1`);
    lines.push(`    MUTESOLO 0 0 0`);
    lines.push(`    IPHASE 0`);
    lines.push(`    PLAYOFFS 0 1`);
    lines.push(`    ISBUS 0 0`);
    lines.push(`    BUSCOMP 0 0 0 0 0`);
    lines.push(`    SHOWINMIX 1 0.6667 0.5 1 0.5 0 0 0`);
    lines.push(`    FREEMODE 0`);
    lines.push(`    SEL 0`);
    lines.push(`    REC 0 0 1 0 0 0 0 0`);
    lines.push(`    VU 2`);
    lines.push(`    TRACKHEIGHT 0 0 0 0 0 0`);
    lines.push(`    INQ 0 0 0 0.5 100 0 0 100`);
    lines.push(`    NCHAN 2`);
    lines.push(`    FX 1`);
    lines.push(`    TRACKID {${generateGUID()}}`);
    lines.push(`    PERF 0`);
    lines.push(`    MIDIOUT -1`);
    lines.push(`    MAINSEND 1 0`);

    // Media item (the stem audio file)
    const itemGUID = generateGUID();
    const takeGUID = generateGUID();

    lines.push(`    <ITEM`);
    lines.push(`      POSITION 0`);
    lines.push(`      SNAPOFFS 0`);
    lines.push(`      LENGTH ${duration.toFixed(10)}`);
    lines.push(`      LOOP 1`);
    lines.push(`      ALLTAKES 0`);
    lines.push(`      FADEIN 1 0.01 0 1 0 0 0`);
    lines.push(`      FADEOUT 1 0.01 0 1 0 0 0`);
    lines.push(`      MUTE 0 0`);
    lines.push(`      SEL 0`);
    lines.push(`      IGUID {${itemGUID}}`);
    lines.push(`      IID ${i + 1}`);
    lines.push(`      NAME "${trackName}"`);
    lines.push(`      VOLPAN 1 0 1 -1`);
    lines.push(`      SOFFS 0`);
    lines.push(`      PLAYRATE 1 1 0 -1 0 0.0025`);
    lines.push(`      CHANMODE 0`);
    lines.push(`      GUID {${takeGUID}}`);
    lines.push(`      <SOURCE WAVE`);
    lines.push(`        FILE "${stemRelPath}"`);
    lines.push(`      >`);
    lines.push(`    >`);

    lines.push(`  >`);
  }

  lines.push('>');

  const rppContent = lines.join('\n') + '\n';
  await writeFile(projectPath, rppContent, 'utf-8');

  return { path: projectPath, tracks: stems.length };
}

/**
 * Generate a pseudo-GUID for Reaper project elements.
 */
function generateGUID() {
  const hex = () => Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, '0');
  return `${hex()}-${hex().slice(0,4)}-${hex().slice(0,4)}-${hex().slice(0,4)}-${hex()}${hex().slice(0,4)}`;
}

export { TRACK_COLORS, TRACK_DEFAULTS };
