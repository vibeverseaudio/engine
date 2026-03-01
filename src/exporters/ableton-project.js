/**
 * Ableton Live Set (.als) Generator — EXPERIMENTAL
 *
 * Generates Ableton Live project files from arrangements.
 * ALS files are gzipped XML. We build the XML and compress it.
 *
 * STATUS: Does not reliably open in Live 12 due to undocumented
 * schema requirements (ClipSlot/Scene validation, etc.).
 * The Reaper .rpp export is the recommended DAW export path.
 *
 * Each stem gets its own audio track with:
 * - Proper volume and pan settings
 * - Audio clips referencing the stem WAV files
 * - Track color coding by instrument type
 */

import { writeFile, mkdir } from 'fs/promises';
import { dirname, resolve, relative } from 'path';
import { gzipSync } from 'zlib';

const ALS_COLORS = {
  kick: 0, snare: 1, clap: 2, hihat: 4, bass: 15,
  chords: 17, melody: 25, arp: 50, pad: 20,
};

const MIX_DEFAULTS = {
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

function xmlEscape(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let nextId = 10;
function id() { return nextId++; }

/**
 * Tiny XML builder — outputs compact XML, no indentation.
 * Usage: tag('Foo', {Id: 1}, tag('Bar', {Value: 'x'}))
 *        tag('Baz', {Value: 'y'})  // self-closing
 */
function tag(name, attrs = {}, ...children) {
  const attrStr = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${xmlEscape(String(v))}"`)
    .join('');
  const inner = children.join('');
  if (!inner) return `<${name}${attrStr} />\n`;
  return `<${name}${attrStr}>\n${inner}</${name}>\n`;
}

function lomId() { return tag('LomId', { Value: 0 }); }

function automationTarget() {
  return tag('AutomationTarget', { Id: id() }, tag('LockEnvelope', { Value: 0 }));
}

function modTarget(name) {
  return tag(name, { Id: id() }, tag('LockEnvelope', { Value: 0 }));
}

function param(name, value) {
  return tag(name, {}, lomId(), tag('Manual', { Value: value }), automationTarget());
}

function rangedParam(name, value, min, max) {
  return tag(name, {},
    lomId(),
    tag('Manual', { Value: value }),
    tag('MidiControllerRange', {}, tag('Min', { Value: min }), tag('Max', { Value: max })),
    automationTarget()
  );
}

function timeSig() {
  return tag('TimeSignature', {},
    tag('TimeSignatures', {},
      tag('RemoteableTimeSignature', { Id: 0 },
        tag('Numerator', { Value: 4 }),
        tag('Denominator', { Value: 4 }),
        tag('Time', { Value: 0 })
      )
    )
  );
}

function fileRef(stemRelPath, stemAbsPath) {
  const parts = stemRelPath.split('/');
  const fileName = parts.pop();
  const dirs = parts;
  const absDirs = dirname(stemAbsPath).split('/').filter(Boolean);

  return tag('FileRef', {},
    tag('HasRelativePath', { Value: 'true' }),
    tag('RelativePathType', { Value: 1 }),
    tag('RelativePath', { Value: dirs.join('/') }),
    tag('Name', { Value: fileName }),
    tag('Type', { Value: 1 }),
    tag('Data'),
    tag('RefersToFolder', { Value: 'false' }),
    tag('SearchHint', {},
      tag('PathHint', { Value: '/' + absDirs.join('/') }),
      tag('FileSize', { Value: 0 }),
      tag('Crc', { Value: 0 }),
      tag('MaxCrcSize', { Value: 16384 }),
      tag('HasExtendedInfo', { Value: 'true' })
    ),
    tag('LivePackName', { Value: '' }),
    tag('LivePackId', { Value: '' })
  );
}

function audioClip(name, color, duration, durationInBeats, stemRelPath, stemAbsPath, sampleRate) {
  const totalSamples = Math.floor(duration * sampleRate);
  const beats = durationInBeats.toFixed(6);
  const secs = duration.toFixed(6);

  return tag('AudioClip', { Id: id(), Time: 0 },
    lomId(),
    tag('LomIdView', { Value: 0 }),
    tag('CurrentStart', { Value: 0 }),
    tag('CurrentEnd', { Value: beats }),
    tag('Loop', {},
      tag('LoopStart', { Value: 0 }),
      tag('LoopEnd', { Value: beats }),
      tag('StartRelative', { Value: 0 }),
      tag('LoopOn', { Value: 'false' }),
      tag('OutMarker', { Value: beats }),
      tag('HiddenLoopStart', { Value: 0 }),
      tag('HiddenLoopEnd', { Value: beats })
    ),
    tag('Name', { Value: name }),
    tag('Annotation', { Value: '' }),
    tag('ColorIndex', { Value: color }),
    tag('LaunchMode', { Value: 0 }),
    tag('LaunchQuantisation', { Value: 0 }),
    timeSig(),
    tag('Envelopes', {}, tag('Envelopes')),
    tag('Legato', { Value: 'false' }),
    tag('Ram', { Value: 'false' }),
    tag('GrooveSettings', {}, tag('GrooveId', { Value: -1 })),
    tag('Disabled', { Value: 'false' }),
    tag('VelocityAmount', { Value: 0 }),
    tag('FollowAction', {},
      tag('FollowTime', { Value: 4 }),
      tag('IsLinked', { Value: 'true' }),
      tag('LoopIterations', { Value: 1 }),
      tag('FollowActionEnabled', { Value: 'false' }),
      tag('FollowActionA', {}, tag('Value', { Value: 0 })),
      tag('FollowActionB', {}, tag('Value', { Value: 0 })),
      tag('FollowChanceA', { Value: 100 }),
      tag('FollowChanceB', { Value: 0 })
    ),
    tag('Grid', {},
      tag('FixedNumerator', { Value: 1 }),
      tag('FixedDenominator', { Value: 16 }),
      tag('GridIntervalPixel', { Value: 20 }),
      tag('Ntoles', { Value: 2 }),
      tag('SnapToGrid', { Value: 'true' }),
      tag('Fixed', { Value: 'false' })
    ),
    tag('FreezeStart', { Value: 0 }),
    tag('FreezeEnd', { Value: 0 }),
    tag('IsWarped', { Value: 'true' }),
    tag('WarpMarkers', {},
      tag('WarpMarker', { Id: id(), SecTime: 0, BeatTime: 0 }),
      tag('WarpMarker', { Id: id(), SecTime: secs, BeatTime: beats })
    ),
    tag('MarkersGenerated', { Value: 'true' }),
    tag('SampleRef', {},
      fileRef(stemRelPath, stemAbsPath),
      tag('LastModDate', { Value: 0 }),
      tag('SourceContext'),
      tag('SampleUsageHint', { Value: 0 }),
      tag('DefaultDuration', { Value: totalSamples }),
      tag('DefaultSampleRate', { Value: sampleRate })
    ),
    tag('Onsets', {}, tag('UserOnsets'), tag('HasUserOnsets', { Value: 'false' })),
    tag('WarpMode', { Value: 0 }),
    tag('GranularityTones', { Value: 30 }),
    tag('GranularityTexture', { Value: 65 }),
    tag('FluctuationTexture', { Value: 25 }),
    tag('TransientResolution', { Value: 6 }),
    tag('TransientLoopMode', { Value: 2 }),
    tag('TransientEnvelope', { Value: 100 }),
    tag('ComplexProFormants', { Value: 100 }),
    tag('ComplexProEnvelope', { Value: 128 }),
    tag('Sync', { Value: 'true' }),
    tag('HiQ', { Value: 'true' }),
    tag('Fade', { Value: 'true' }),
    tag('Fades', {},
      tag('FadeInLength', { Value: 0 }),
      tag('FadeOutLength', { Value: 0 }),
      tag('ClipFadesAreInitialized', { Value: 'true' }),
      tag('CrossfadeInState', { Value: 0 }),
      tag('FadeInCurveSkew', { Value: 0 }),
      tag('FadeInCurveSlope', { Value: 0 }),
      tag('FadeOutCurveSkew', { Value: 0 }),
      tag('FadeOutCurveSlope', { Value: 0 }),
      tag('IsDefaultFadeIn', { Value: 'true' }),
      tag('IsDefaultFadeOut', { Value: 'true' })
    ),
    tag('PitchCoarse', { Value: 0 }),
    tag('PitchFine', { Value: 0 }),
    tag('SampleVolume', { Value: 1 }),
    tag('MarkerDensity', { Value: 2 }),
    tag('AutoWarpTolerance', { Value: 4 })
  );
}

function clipSlot() {
  return tag('ClipSlot', { Id: id() },
    lomId(),
    tag('Value'),
    tag('HasStop', { Value: 'true' }),
    tag('NeedRefreeze', { Value: 'true' })
  );
}

function buildScene(bpm) {
  return tag('Scene', { Id: id() },
    lomId(),
    tag('FollowAction', {},
      tag('FollowTime', { Value: 4 }),
      tag('IsLinked', { Value: 'true' }),
      tag('LoopIterations', { Value: 1 }),
      tag('FollowActionEnabled', { Value: 'false' }),
      tag('FollowActionA', {}, tag('Value', { Value: 0 })),
      tag('FollowActionB', {}, tag('Value', { Value: 0 })),
      tag('FollowChanceA', { Value: 100 }),
      tag('FollowChanceB', { Value: 0 })
    ),
    tag('Name', { Value: '' }),
    tag('Annotation', { Value: '' }),
    tag('Color', { Value: -1 }),
    tag('Tempo', { Value: bpm }),
    tag('IsTempoEnabled', { Value: 'false' }),
    tag('TimeSignatureId', { Value: 201 }),
    tag('IsTimeSignatureEnabled', { Value: 'false' }),
    tag('LaunchStyle', { Value: 0 })
  );
}

function buildAudioTrack(trackId, name, color, stemRelPath, stemAbsPath, duration, durationInBeats, sampleRate, stemName) {
  const mix = MIX_DEFAULTS[stemName] || { vol: 0.5, pan: 0.0 };

  return tag('AudioTrack', { Id: trackId },
    lomId(),
    tag('LomIdView', { Value: 0 }),
    tag('TrackDelay', {}, tag('Value', { Value: 0 }), tag('IsValueSampleBased', { Value: 'false' })),
    tag('Name', {},
      tag('EffectiveName', { Value: name }),
      tag('UserName', { Value: name }),
      tag('Annotation', { Value: '' })
    ),
    tag('ColorIndex', { Value: color }),
    tag('TrackGroupId', { Value: -1 }),
    tag('TrackUnfolded', { Value: 'true' }),
    tag('DevicesListWrapper', { LomId: 0 }),
    tag('ClipSlotsListWrapper', { LomId: 0 }),
    tag('Freeze', { Value: 'false' }),
    tag('DeviceChain', {},
      tag('AudioInputRouting', {},
        tag('Target', { Value: 'AudioIn/External/M0' }),
        tag('UpperDisplayString', { Value: 'Ext. In' }),
        tag('LowerDisplayString', { Value: '1' })
      ),
      tag('AudioOutputRouting', {},
        tag('Target', { Value: 'AudioOut/Master' }),
        tag('UpperDisplayString', { Value: 'Master' }),
        tag('LowerDisplayString', { Value: '' })
      ),
      tag('Mixer', {},
        lomId(), tag('LomIdView', { Value: 0 }),
        tag('IsExpanded', { Value: 'true' }),
        param('On', 'true'),
        rangedParam('Volume', mix.vol, '0.0003162277571', '1.99526238'),
        rangedParam('Pan', mix.pan, -1, 1),
        tag('SendsListWrapper', { LomId: 0 }),
        param('Speaker', 'true'),
        tag('SoloSink', { Value: 'false' }),
        param('CrossFadeState', 1)
      ),
      tag('MainSequencer', {},
        lomId(), tag('LomIdView', { Value: 0 }),
        tag('IsExpanded', { Value: 'true' }),
        param('On', 'true'),
        tag('ClipSlotList', {}, clipSlot()),
        tag('MonitoringEnum', { Value: 2 }),
        tag('Sample', {},
          lomId(),
          tag('ArrangerAutomation', {},
            tag('Events', {},
              audioClip(name, color, duration, durationInBeats, stemRelPath, stemAbsPath, sampleRate)
            )
          )
        ),
        modTarget('VolumeModulationTarget'),
        modTarget('TranspositionModulationTarget'),
        modTarget('GrainSizeModulationTarget'),
        modTarget('FluxModulationTarget'),
        modTarget('SampleOffsetModulationTarget')
      )
    )
  );
}

function buildMasterTrack(bpm) {
  return tag('MasterTrack', {},
    lomId(), tag('LomIdView', { Value: 0 }),
    tag('Name', {},
      tag('EffectiveName', { Value: 'Master' }),
      tag('UserName', { Value: '' }),
      tag('Annotation', { Value: '' })
    ),
    tag('ColorIndex', { Value: -1 }),
    tag('DeviceChain', {},
      tag('AudioOutputRouting', {},
        tag('Target', { Value: 'AudioOut/External/S0' }),
        tag('UpperDisplayString', { Value: 'Ext. Out' }),
        tag('LowerDisplayString', { Value: '1/2' })
      ),
      tag('Mixer', {},
        lomId(), tag('LomIdView', { Value: 0 }),
        tag('IsExpanded', { Value: 'true' }),
        param('On', 'true'),
        param('Volume', 1),
        param('Pan', 0),
        tag('SendsListWrapper', { LomId: 0 }),
        param('Speaker', 'true'),
        tag('SoloSink', { Value: 'false' }),
        param('CrossFadeState', 1),
        tag('Tempo', {},
          lomId(),
          tag('Manual', { Value: bpm }),
          automationTarget()
        ),
        timeSig()
      ),
      tag('FreezeSequencer', {},
        tag('LomId', { Value: 0 }),
        tag('LomIdView', { Value: 0 }),
        tag('IsExpanded', { Value: 'true' }),
        param('On', 'true'),
        tag('ClipSlotList', {}, clipSlot())
      )
    )
  );
}

export async function generateAbletonProject(opts) {
  const {
    projectPath, stems, bpm = 120, sampleRate = 44100,
    duration = 30, key = 'C', genre = 'unknown',
  } = opts;

  nextId = 10;
  await mkdir(dirname(projectPath), { recursive: true });

  const projectDir = dirname(resolve(projectPath));
  const durationInBeats = (duration / 60) * bpm;
  const beats = durationInBeats.toFixed(6);

  // Build tracks
  const tracks = stems.map(stem => {
    const trackName = stem.name.charAt(0).toUpperCase() + stem.name.slice(1);
    const color = ALS_COLORS[stem.name] ?? 10;
    const absPath = resolve(stem.path);
    const relPath = relative(projectDir, absPath).replace(/\\/g, '/');
    return buildAudioTrack(id(), trackName, color, relPath, absPath, duration, durationInBeats, sampleRate, stem.name);
  }).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    tag('Ableton', { MajorVersion: 5, MinorVersion: '11.0_11300', SchemaChangeCount: 3, Creator: 'Ableton Live 11.3.21', Revision: '' },
      tag('LiveSet', {},
        tag('NextPointeeId', { Value: '__NPT__' }),
        tag('OverwriteProtectionNumber', { Value: 2819 }),
        lomId(), tag('LomIdView', { Value: 0 }),
        tag('Tracks', {}, tracks),
        buildMasterTrack(bpm),
        tag('Scenes', {}, buildScene(bpm)),
        tag('Transport', {},
          tag('PhaseNudgeTempo', { Value: 10 }),
          tag('LoopOn', { Value: 'true' }),
          tag('LoopStart', { Value: 0 }),
          tag('LoopLength', { Value: beats }),
          tag('CurrentTime', { Value: 0 }),
          tag('PunchIn', { Value: 'false' }),
          tag('PunchOut', { Value: 'false' }),
          tag('MetronomeOn', { Value: 'false' }),
          tag('DrawMode', { Value: 'false' })
        ),
        tag('Annotation', { Value: `AI Music Engine | Key: ${key} | BPM: ${bpm} | Genre: ${genre}` }),
        tag('GlobalQuantisation', { Value: 4 }),
        tag('AutoQuantisation', { Value: 0 }),
        tag('InKey', { Value: 'false' }),
        tag('ViewData', { Value: '{}' })
      )
    ).replace('__NPT__', String(nextId));

  const compressed = gzipSync(Buffer.from(xml, 'utf-8'), { level: 9 });
  await writeFile(projectPath, compressed);
  return { path: projectPath, tracks: stems.length, size: compressed.length };
}

export { ALS_COLORS };
