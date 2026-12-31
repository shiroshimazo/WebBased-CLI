import assert from 'node:assert/strict';
import test from 'node:test';
import { claudeArgs, codexRequest, requestOptions } from './answer.js';
import { streamAnswer } from '../web/src/api.js';

const body = {
  cli: 'codex', model: 'gpt-test', effort: 'high', cwd: process.cwd(),
  mode: 'ask', question: 'What changed?', history: [{ question: 'Earlier', text: 'Context' }],
};

test('only Edit enables writes and Plan supplies a planning instruction', () => {
  for (const mode of ['ask', 'plan', 'edit']) {
    const options = requestOptions({ ...body, mode });
    assert.match(options.prompt, /Earlier.*Context/);
    if (mode === 'plan') assert.match(options.prompt, /step-by-step plan/);
    const codex = codexRequest(options);
    assert.equal(codex.sandbox, mode === 'edit' ? 'workspace-write' : 'read-only');
    assert.equal(codex.model, body.model);
    const args = claudeArgs(options);
    assert.equal(args.includes('acceptEdits'), mode === 'edit');
    assert.equal(args[args.indexOf('--tools') + 1].includes('Write'), mode === 'edit');
    assert.equal(args[args.indexOf('--effort') + 1], body.effort);
  }
});

test('rejects arbitrary commands, unsafe flags and unknown modes', () => {
  for (const patch of [{ cli: 'cmd' }, { model: '--help' }, { model: 'name&exit' },
    { effort: 'high\nexit' }, { mode: 'auto' }, { cwd: '..' }]) {
    assert.throws(() => requestOptions({ ...body, ...patch }));
  }
});

test('answer reader handles split UTF-8 and rejects incomplete or failed streams', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), body);
    assert.equal(options.headers['x-website-cli-token'], 'token');
    const bytes = new TextEncoder().encode('{"text":"你好"}\n{"text":"!"}\n{"done":true}\n');
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 11));
        controller.enqueue(bytes.slice(11));
        controller.close();
      },
    }));
  });
  const collect = () => Array.fromAsync(streamAnswer('token', body));
  assert.deepEqual(await collect(), ['你好', '!']);
  mock.mock.mockImplementation(async () => new Response('{"text":"partial"}\n'));
  await assert.rejects(collect, /closed/);
  mock.mock.mockImplementation(async () => new Response('{"error":"Provider offline"}\n'));
  await assert.rejects(collect, /Provider offline/);
});
