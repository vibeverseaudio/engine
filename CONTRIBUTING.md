# Contributing

## Development Setup

1. Use Node.js 18+.
2. Install dev dependencies:
   - `npm install`
3. Run checks before opening a PR:
   - `npm run lint`
   - `npm test`

## Pull Request Guidelines

1. Keep changes focused and small.
2. Add tests for behavior changes and bug fixes.
3. Update docs for public API or CLI changes.
4. Avoid introducing runtime dependencies unless discussed first.

## Project Principles

1. Keep the core engine zero-dependency at runtime.
2. Keep package-root imports side-effect free.
3. Preserve deterministic behavior where possible (seeded/random workflows).
4. Prioritize reliability for offline game-development workflows.
