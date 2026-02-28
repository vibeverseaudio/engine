/**
 * Ableton Live Set (.als) Generator
 *
 * Generates valid Ableton Live project files from arrangements.
 * ALS files are gzipped XML. We build the XML and compress it.
 *
 * Each stem gets its own audio track with:
 * - Proper volume and pan settings
 * - Audio clips referencing the stem WAV files
 * - Track color coding by instrument type
 */

import { writeFile, mkdir } from 'fs/promises';
import { dirname, resolve, relative } from 'path';
import { gzipSync } from 'zlib';

// Ableton track colors (0-69 index into Ableton's palette)
const ALS_COLORS = {
  kick:   0,   // Red
  snare:  1,   // Orange
  clap:   2,   // Light Orange
  hihat:  4,   // Yellow
  bass:   15,  // Blue
  chords: 17,  // Light Blue
  melody: 25,  // Green
  arp:    50,  // Purple
  pad:    20,  // Teal
};

/**
 * Escape XML special characters.
 */
function xmlEscape(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generate a unique Ableton ID (incrementing integer).
 */
let nextId = 10;
function alsId() {
  return nextId++;
}

/**
 * Generate an Ableton Live Set file (.als) from stems.
 *
 * @param {Object} opts
 * @param {string} opts.projectPath - Output .als file path
 * @param {Array<{name: string, path: string, size?: number}>} opts.stems - Stem file info
 * @param {number} opts.bpm - Project tempo
 * @param {number} opts.sampleRate - Audio sample rate
 * @param {number} opts.duration - Total duration in seconds
 * @param {string} opts.key - Musical key
 * @param {string} opts.genre - Genre name
 */
export async function generateAbletonProject(opts) {
  const {
    projectPath,
    stems,
    bpm = 120,
    sampleRate = 44100,
    duration = 30,
    key = 'C',
    genre = 'unknown',
  } = opts;

  // Reset ID counter for each project
  nextId = 10;

  await mkdir(dirname(projectPath), { recursive: true });

  const projectDir = dirname(resolve(projectPath));
  const durationInBeats = (duration / 60) * bpm;

  let xml = '';

  // XML header and Ableton container
  xml += `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<Ableton MajorVersion="5" MinorVersion="11.0.0" SchemaChangeCount="3" Creator="AI Music Samples" Revision="">\n`;

  // LiveSet
  xml += `  <LiveSet>\n`;
  xml += `    <NextPointeeId Value="${alsId()}" />\n`;
  xml += `    <OverwriteProtectionNumber Value="2819" />\n`;

  // Master Track
  xml += buildMasterTrack(bpm);

  // Tracks container
  xml += `    <Tracks>\n`;

  for (let i = 0; i < stems.length; i++) {
    const stem = stems[i];
    const trackName = stem.name.charAt(0).toUpperCase() + stem.name.slice(1);
    const color = ALS_COLORS[stem.name] ?? 10;
    const stemAbsPath = resolve(stem.path);
    const stemRelPath = relative(projectDir, stemAbsPath).replace(/\\/g, '/');

    xml += buildAudioTrack({
      id: alsId(),
      name: trackName,
      color,
      stemPath: stemRelPath,
      stemAbsPath,
      duration,
      durationInBeats,
      sampleRate,
      trackIndex: i,
      stemName: stem.name,
    });
  }

  xml += `    </Tracks>\n`;

  // Scenes
  xml += `    <Scenes>\n`;
  xml += `      <Scene Id="${alsId()}">\n`;
  xml += `        <Name Value="Main" />\n`;
  xml += `        <Annotation Value="AI Music Samples | Key: ${xmlEscape(key)} | BPM: ${bpm} | Genre: ${xmlEscape(genre)}" />\n`;
  xml += `        <Color Value="-1" />\n`;
  xml += `        <Tempo Value="${bpm}" />\n`;
  xml += `        <IsTempoEnabled Value="true" />\n`;
  xml += `        <TimeSignatureId Value="201" />\n`;
  xml += `        <IsTimeSignatureEnabled Value="false" />\n`;
  xml += `        <LaunchStyle Value="0" />\n`;
  xml += `        <FollowAction Value="0" />\n`;
  xml += `      </Scene>\n`;
  xml += `    </Scenes>\n`;

  // Transport
  xml += `    <Transport>\n`;
  xml += `      <PhaseNudgeTempo Value="10" />\n`;
  xml += `      <LoopOn Value="true" />\n`;
  xml += `      <LoopStart Value="0" />\n`;
  xml += `      <LoopLength Value="${durationInBeats.toFixed(6)}" />\n`;
  xml += `      <CurrentTime Value="0" />\n`;
  xml += `      <PunchIn Value="false" />\n`;
  xml += `      <PunchOut Value="false" />\n`;
  xml += `      <MetronomeOn Value="false" />\n`;
  xml += `      <DrawMode Value="false" />\n`;
  xml += `    </Transport>\n`;

  // Song info annotation
  xml += `    <Annotation Value="${xmlEscape(`AI Music Samples - Auto-Generated Project\nKey: ${key} | BPM: ${bpm} | Genre: ${genre}\nGenerated: ${new Date().toISOString()}`)}" />\n`;

  // Global quantization and groove
  xml += `    <GlobalQuantisation Value="4" />\n`;
  xml += `    <AutoQuantisation Value="0" />\n`;
  xml += `    <InKey Value="false" />\n`;

  // View data
  xml += `    <ViewData Value="{}" />\n`;

  xml += `  </LiveSet>\n`;
  xml += `</Ableton>\n`;

  // Gzip the XML to create .als file
  const compressed = gzipSync(Buffer.from(xml, 'utf-8'), { level: 9 });
  await writeFile(projectPath, compressed);

  return { path: projectPath, tracks: stems.length, size: compressed.length };
}

/**
 * Build master track XML.
 */
function buildMasterTrack(bpm) {
  let xml = '';
  xml += `    <MasterTrack>\n`;
  xml += `      <DeviceChain>\n`;
  xml += `        <Mixer>\n`;
  xml += `          <Volume>\n`;
  xml += `            <Manual Value="0.85" />\n`;
  xml += `            <AutomationTarget Id="${alsId()}" />\n`;
  xml += `          </Volume>\n`;
  xml += `          <Pan>\n`;
  xml += `            <Manual Value="0" />\n`;
  xml += `            <AutomationTarget Id="${alsId()}" />\n`;
  xml += `          </Pan>\n`;
  xml += `          <Tempo>\n`;
  xml += `            <Manual Value="${bpm}" />\n`;
  xml += `            <AutomationTarget Id="${alsId()}" />\n`;
  xml += `          </Tempo>\n`;
  xml += `          <CrossFade Value="0" />\n`;
  xml += `        </Mixer>\n`;
  xml += `      </DeviceChain>\n`;
  xml += `    </MasterTrack>\n`;
  return xml;
}

/**
 * Build an audio track XML element.
 */
function buildAudioTrack(opts) {
  const { id, name, color, stemPath, stemAbsPath, duration, durationInBeats, sampleRate, trackIndex, stemName } = opts;

  // Volume/pan defaults per instrument
  const mixDefaults = {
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

  const mix = mixDefaults[stemName] || { vol: 0.5, pan: 0.0 };
  const clipId = alsId();
  const sampleRefId = alsId();

  let xml = '';
  xml += `      <AudioTrack Id="${id}">\n`;
  xml += `        <Name Value="${xmlEscape(name)}" />\n`;
  xml += `        <Color Value="${color}" />\n`;
  xml += `        <TrackDelay Value="0" />\n`;
  xml += `        <TrackUnfolded Value="true" />\n`;

  // Device chain with mixer settings
  xml += `        <DeviceChain>\n`;
  xml += `          <Mixer>\n`;
  xml += `            <Volume>\n`;
  xml += `              <Manual Value="${mix.vol}" />\n`;
  xml += `              <AutomationTarget Id="${alsId()}" />\n`;
  xml += `            </Volume>\n`;
  xml += `            <Pan>\n`;
  xml += `              <Manual Value="${mix.pan}" />\n`;
  xml += `              <AutomationTarget Id="${alsId()}" />\n`;
  xml += `            </Pan>\n`;
  xml += `            <SendsListWrapper LockId="${alsId()}" />\n`;
  xml += `            <Speaker>\n`;
  xml += `              <Manual Value="true" />\n`;
  xml += `              <AutomationTarget Id="${alsId()}" />\n`;
  xml += `            </Speaker>\n`;
  xml += `            <SoloSink Value="false" />\n`;
  xml += `            <Tempo>\n`;
  xml += `              <Manual Value="false" />\n`;
  xml += `            </Tempo>\n`;
  xml += `            <CrossFadeState Value="0" />\n`;
  xml += `          </Mixer>\n`;

  // Main sequencer with audio clip
  xml += `          <MainSequencer>\n`;
  xml += `            <ClipTimeable>\n`;
  xml += `              <ArrangerAutomation>\n`;
  xml += `                <Events>\n`;

  // Audio clip
  xml += `                  <AudioClip Id="${clipId}" Time="0">\n`;
  xml += `                    <Name Value="${xmlEscape(name)}" />\n`;
  xml += `                    <Color Value="${color}" />\n`;
  xml += `                    <CurrentStart Value="0" />\n`;
  xml += `                    <CurrentEnd Value="${durationInBeats.toFixed(6)}" />\n`;
  xml += `                    <Loop>\n`;
  xml += `                      <LoopStart Value="0" />\n`;
  xml += `                      <LoopEnd Value="${durationInBeats.toFixed(6)}" />\n`;
  xml += `                      <StartRelative Value="0" />\n`;
  xml += `                      <LoopOn Value="false" />\n`;
  xml += `                      <OutMarker Value="${durationInBeats.toFixed(6)}" />\n`;
  xml += `                      <HiddenLoopStart Value="0" />\n`;
  xml += `                      <HiddenLoopEnd Value="${durationInBeats.toFixed(6)}" />\n`;
  xml += `                    </Loop>\n`;
  xml += `                    <Disabled Value="false" />\n`;
  xml += `                    <IsWarped Value="true" />\n`;
  xml += `                    <SampleRef Id="${sampleRefId}">\n`;
  xml += `                      <FileRef>\n`;
  xml += `                        <RelativePath Value="${xmlEscape(stemPath)}" />\n`;
  xml += `                        <Path Value="${xmlEscape(stemAbsPath)}" />\n`;
  xml += `                        <Type Value="1" />\n`;
  xml += `                      </FileRef>\n`;
  xml += `                      <DefaultDuration Value="${Math.floor(duration * sampleRate)}" />\n`;
  xml += `                      <DefaultSampleRate Value="${sampleRate}" />\n`;
  xml += `                    </SampleRef>\n`;
  xml += `                    <WarpMode Value="0" />\n`;
  xml += `                    <WarpMarkers>\n`;
  xml += `                      <WarpMarker SecTime="0" BeatTime="0" />\n`;
  xml += `                      <WarpMarker SecTime="${duration.toFixed(6)}" BeatTime="${durationInBeats.toFixed(6)}" />\n`;
  xml += `                    </WarpMarkers>\n`;
  xml += `                  </AudioClip>\n`;

  xml += `                </Events>\n`;
  xml += `              </ArrangerAutomation>\n`;
  xml += `            </ClipTimeable>\n`;
  xml += `          </MainSequencer>\n`;

  xml += `        </DeviceChain>\n`;
  xml += `      </AudioTrack>\n`;

  return xml;
}

export { ALS_COLORS };
