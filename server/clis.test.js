import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { detectClis } from './clis.js';

test('detects installed commands once and skips folders and unrelated files', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'termyx-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const windows = process.platform === 'win32';
  await mkdir(path.join(dir, windows ? 'claude.exe' : 'claude'));
  await writeFile(path.join(dir, 'claude.txt'), '');
  assert.deepEqual(await detectClis(dir), []);
  await writeFile(path.join(dir, windows ? 'codex.cmd' : 'codex'), '', { mode: 0o755 });
  await writeFile(path.join(dir, windows ? 'opencode.ps1' : 'opencode'), '', { mode: 0o755 });
  assert.deepEqual(await detectClis([dir, dir].join(path.delimiter)), ['codex', 'opencode']);
});
