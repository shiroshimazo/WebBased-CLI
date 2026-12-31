import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { detectClis } from './clis.js';
import { interruptOpenCode, openCodeSession } from './models.js';

const instructions = {
  ask: 'Answer the question. Do not change files.',
  plan: 'Provide a concrete step-by-step plan. Do not implement it or change files.',
  edit: 'Implement the requested changes in the working directory. Report what changed.',
};

export function requestOptions(body) {
  const { cli, cwd, mode, model, effort, question, history = [] } = body ?? {};
  if (!['codex', 'claude', 'opencode'].includes(cli) || !Object.hasOwn(instructions, mode) ||
      typeof mode !== 'string' || typeof cwd !== 'string' || !path.isAbsolute(cwd) || cwd.includes('\0') ||
      typeof model !== 'string' || (model && !/^[\w~][\w./:+~[\]-]*$/.test(model)) ||
      typeof effort !== 'string' || !/^[\w-]{0,40}$/.test(effort) ||
      typeof question !== 'string' || !question.trim() || !Array.isArray(history) ||
      history.some(turn => typeof turn?.question !== 'string' || typeof turn.text !== 'string')) {
    throw new Error('Invalid composer request.');
  }
  const context = history.length ? 'Previous conversation (context only):\n' + JSON.stringify(history) + '\n\n' : '';
  const prompt = context + instructions[mode] + '\n\nUser request:\n' + question;
  return { cli, cwd, mode, model, effort, prompt };
}

export function claudeArgs({ mode, model, effort }) {
  const edit = mode === 'edit';
  return ['-p', '--safe-mode', '--verbose', '--output-format', 'stream-json', '--include-partial-messages',
    '--no-session-persistence', '--strict-mcp-config', '--permission-mode', edit ? 'acceptEdits' : 'dontAsk',
    '--tools', edit ? 'Read,Glob,Grep,Edit,Write' : 'Read,Glob,Grep',
    ...(model && model !== 'default' ? ['--model', model] : []), ...(effort ? ['--effort', effort] : [])];
}

export function codexRequest({ cwd, mode, model }) {
  return { cwd, model: model || undefined, ephemeral: true, approvalPolicy: 'never',
    sandbox: mode === 'edit' ? 'workspace-write' : 'read-only' };
}

function terminate(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill());
  } else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill(); }
  }
}

export async function answer(req, res) {
  let options;
  try {
    options = requestOptions(req.body);
    if (!(await stat(options.cwd)).isDirectory() || !(await detectClis()).includes(options.cli)) throw new Error();
  } catch {
    return res.status(400).json({ error: 'Check the project folder, CLI and model settings.' });
  }
  if (res.destroyed) return;
  const { cli, cwd, mode, model, effort, prompt } = options;
  res.set('Content-Type', 'application/x-ndjson');
  res.flushHeaders();
  let child, session, ended = false, received = false;
  const send = event => res.write(JSON.stringify(event) + '\n');
  function finish(error) {
    if (ended) return;
    ended = true;
    clearTimeout(timeout);
    if (session && (error || res.destroyed)) interruptOpenCode(session, cwd).catch(() => {});
    if (child) terminate(child);
    if (res.destroyed) return;
    if (error || !received) send({ error: error || cli + ' returned no answer. Check login and model availability.' });
    else send({ done: true });
    res.end();
  }
  const timeout = setTimeout(() => finish('Request timed out.'), 10 * 60 * 1000);
  res.on('close', () => finish());
  try {
    let args;
    if (cli === 'opencode') {
      session = await openCodeSession(model, effort, cwd, mode);
      if (ended) return;
      args = ['run', '--format', 'json', '--session', session];
    } else args = cli === 'claude' ? claudeArgs(options) : ['app-server'];
    const windows = process.platform === 'win32';
    child = spawn(windows ? 'cmd.exe' : cli, windows ? ['/d', '/c', cli, ...args] : args, {
      cwd, windowsHide: true, detached: !windows,
      env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1',
        ...(cli === 'claude' && { CLAUDE_CODE_MAX_RETRIES: '0', ANTHROPIC_MAX_RETRIES: '0' }) },
    });
    const failed = () => finish('Could not run ' + cli + '. Check CLI login, model and effort.');
    child.on('error', failed);
    child.stdin.on('error', failed);
    child.stderr.on('data', data => {
      if (cli === 'claude' && /API Error: 503/.test(data.toString())) {
        finish('Claude gateway unavailable (503). Choose another model or check the configured provider.');
      }
    });
    child.on('close', code => code === 0 && cli !== 'codex' ? finish() : failed());
    const rpc = (id, method, params) => child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    if (cli === 'codex') rpc(1, 'initialize', { clientInfo: { name: 'termyx', version: '1.0.0' } });
    else child.stdin.end(prompt + '\n');
    function append(text) {
      if (typeof text !== 'string' || !text) return;
      received = true;
      send({ text });
    }
    const lines = createInterface({ input: child.stdout });
    let itemId;
    for await (const line of lines) {
      if (ended) break;
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (cli === 'codex') {
        const { id, method, params, result, error } = event;
        if (error) return finish(error.message);
        if (method && id != null) return finish('This action requires approval. Use the terminal to review it.');
        if (id === 1) {
          rpc(undefined, 'initialized', {});
          rpc(2, 'thread/start', codexRequest(options));
        } else if (id === 2) {
          rpc(3, 'turn/start', { threadId: result.thread.id, effort: effort || undefined,
            input: [{ type: 'text', text: prompt, text_elements: [] }] });
        } else if (method === 'item/agentMessage/delta') {
          if (received && itemId !== params.itemId) append('\n\n');
          itemId = params.itemId;
          append(params.delta);
        } else if (method === 'item/completed' && params.item.type === 'agentMessage' && params.item.id !== itemId) {
          append((received ? '\n\n' : '') + params.item.text);
        } else if (method === 'turn/completed') {
          return finish(params.turn.status === 'completed' ? null : params.turn.error?.message || 'Codex stopped.');
        }
      } else if (cli === 'claude') {
        if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') append(event.event.delta.text);
        if (event.type === 'result') {
          if (event.is_error) return finish(event.result || 'Claude failed.');
          if (!received) append(event.result);
          return finish();
        }
      } else {
        if (event.type === 'error') return finish(event.error?.data?.message || 'OpenCode failed.');
        if (event.type === 'text') append(event.part?.text);
        if (event.type === 'text_delta') append(event.delta);
      }
    }
  } catch {
    finish('Failed to start or read ' + cli + '. Check the project and model.');
  }
}
