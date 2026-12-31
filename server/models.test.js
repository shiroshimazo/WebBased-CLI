import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openCodeSession } from './models.js';
import { launchCommand } from '../web/src/launchCommand.js';

test('launch uses the selected CLI model and reasoning level', () => {
  assert.equal(launchCommand('codex', 'test-model', 'ultra'), 'codex --model "test-model" -c model_reasoning_effort="ultra"');
  assert.equal(launchCommand('claude', 'opus', 'max'), 'claude --model "opus" --effort max');
  assert.equal(launchCommand('claude', 'default', 'low'), 'claude --effort low');
  assert.equal(launchCommand('opencode', 'provider/test', 'high', 'ses_abc'), 'opencode --session ses_abc');
  assert.equal(launchCommand('codex', '', ''), 'codex');
  assert.throws(() => launchCommand('codex', 'test;exit', 'low'));
  assert.throws(() => launchCommand('claude', 'opus', 'high\nexit'));
  assert.throws(() => launchCommand('opencode', 'a/b', '', 'ses_x&exit'));
});

test('OpenCode receives a nested model ID and variant as JSON', async t => {
  await assert.rejects(openCodeSession('provider/test&exit', 'low'));
  const dir = await mkdtemp(path.join(tmpdir(), 'picker-'));
  const oldPath = process.env.PATH;
  t.after(async () => {
    process.env.PATH = oldPath;
    await rm(dir, { recursive: true, force: true });
  });
  const windows = process.platform === 'win32';
  await writeFile(path.join(dir, 'check.cjs'), [
    "const assert = require('node:assert/strict');",
    "assert.deepEqual(process.argv.slice(2,6), ['api','POST','/api/session','--data']);",
    "const location = { directory: process.cwd() };",
    "assert.deepEqual(JSON.parse(process.argv[6]), {location,model:{providerID:'provider',id:'~org/model:free',variant:'high'}});",
    "console.log(JSON.stringify({data:{id:'ses_test',location}}));",
  ].join('\n'));
  await writeFile(path.join(dir, windows ? 'opencode.cmd' : 'opencode'),
    windows ? '@node check.cjs %*\r\n' : '#!/bin/sh\nnode check.cjs "$@"\n', { mode: 0o755 });
  process.env.PATH = dir + path.delimiter + oldPath;
  assert.equal(await openCodeSession('provider/~org/model:free', 'high', dir), 'ses_test');
});
