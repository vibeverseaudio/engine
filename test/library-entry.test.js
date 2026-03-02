import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

describe('Library/CLI entrypoints', () => {
  it('importing src/index.js does not auto-run CLI', () => {
    const result = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', 'await import("./src/index.js");'],
      { cwd: ROOT, encoding: 'utf8' }
    );

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), '', 'import should be side-effect free');
  });

  it('running src/index.js without args shows help instead of running demo', () => {
    const result = spawnSync(
      process.execPath,
      ['src/index.js'],
      { cwd: ROOT, encoding: 'utf8' }
    );

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Vibeverse - Commands:/);
    assert.doesNotMatch(result.stdout, /Full Demo Pipeline/);
  });
});
