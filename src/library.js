/**
 * Public library entry point (side-effect free).
 * Import from the package root to use Vibeverse programmatically.
 */

export { Composer } from './composer.js';
export { Mixer } from './mixer.js';
export { SampleCatalog } from './catalog.js';

export { evaluateSong, formatReport } from './evaluation/song-evaluator.js';
export { resolveTrackEffects, GENRE_TRACK_PRESETS, PRESET_GENRES } from './genre-presets.js';
export { loadKits, saveKit, deleteKit, autoGenerateKit } from './kits.js';
export { bulkImport } from './import/bulk-importer.js';
export { checkAiServer, listModels, generateAiSample, generateAndCatalog } from './ai-bridge.js';

export * from './generator.js';
export * from './effects.js';
