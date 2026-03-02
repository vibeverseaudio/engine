# Changelog

All notable changes to this project are documented here.

## [0.1.0] - 2026-03-02

### Added

1. Side-effect-free library entrypoint at `src/library.js`.
2. Package export map and CLI bin metadata in `package.json`.
3. New regression tests for:
   - CLI side effects on import
   - Catalog serialization and legacy normalization
4. Release-prep docs:
   - `LICENSE`
   - `CONTRIBUTING.md`
   - `SECURITY.md`

### Changed

1. CLI entrypoint (`src/index.js`) now runs only when executed directly.
2. Default CLI behavior without a command now shows help.
3. Catalog persistence now strips `audioData` from disk output.
4. Catalog entries now retain/import:
   - `classification`
   - `keyMode`
   - `keyConfidence`
   - `bpmConfidence`
5. Legacy catalog loading now normalizes entries and flags `needsCompaction`.
6. Package and product naming updated from `ai-music-engine` to `vibeverse`.

### Fixed

1. Importing `src/index.js` no longer auto-runs demo generation.
2. Large `catalog.json` growth from persisted raw `audioData` is prevented.
3. Import-time classification metadata now survives persistence for composer logic.
