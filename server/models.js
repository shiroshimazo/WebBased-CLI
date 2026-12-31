import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

function run(cli, args, input = '', cwd = os.homedir()) {
  return new Promise((resolve, reject) => {
    const windows = process.platform === 'win32';
    const child = execFile(windows ? 'cmd.exe' : cli, windows ? ['/d', '/c', cli, ...args] : args, {
      cwd, windowsHide: true, timeout: 20000, maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' },
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', reject);
    child.stdin.end(input);
  });
}

export async function listModels(cli) {
  if (cli === 'codex') {
    const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
    const { models } = JSON.parse(await readFile(path.join(home, 'models_cache.json'), 'utf8'));
    return models.filter(m => m.visibility === 'list').map(m => ({
      id: m.slug, name: m.display_name || m.slug,
      efforts: (m.supported_reasoning_levels ?? []).map(level => level.effort),
    }));
  }
  if (cli === 'claude') {
    const init = { type: 'control_request', request_id: 'picker', request: { subtype: 'initialize' } };
    const output = await run(cli, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json',
      '--verbose', '--no-session-persistence'], JSON.stringify(init) + '\n');
    for (const line of output.trim().split('\n')) {
      const models = JSON.parse(line).response?.response?.models;
      if (models) return models.map(m => ({
        id: m.value, name: m.resolvedModel || m.displayName, efforts: m.supportedEffortLevels ?? [],
      }));
    }
  }
  if (cli === 'opencode') {
    const { data } = JSON.parse(await run(cli, ['api', 'GET', '/api/model']));
    return data.map(m => ({
      id: m.providerID + '/' + m.id, name: m.name || m.id,
      efforts: (m.variants ?? []).map(v => v.id),
    }));
  }
  throw new Error('Model list unavailable');
}

export async function openCodeSession(model, effort, cwd, mode) {
  // Only allow command-safe IDs, including nested provider paths.
  if (typeof model !== 'string' || (!(mode && !model) && !/^[\w.-]+\/[\w./:+~-]+$/.test(model)) ||
      typeof effort !== 'string' || !/^[\w-]*$/.test(effort)) throw new Error('Invalid model or variant');
  const split = model.indexOf('/');
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) throw new Error('Invalid working directory');
  const body = { location: { directory: cwd } };
  if (model) body.model = { providerID: model.slice(0, split), id: model.slice(split + 1), variant: effort || undefined };
  if (mode) {
    body.agent = mode === 'edit' ? 'build' : 'plan';
    body.permissions = [{ action: '*', resource: '*', effect: 'deny' }];
    for (const action of ['read', 'glob', 'grep', ...(mode === 'edit' ? ['edit'] : [])]) {
      body.permissions.push({ action, resource: '*', effect: 'allow' });
    }
  }
  // cmd.exe expands shell characters even inside quoted JSON. Escape them as JSON code units.
  const json = JSON.stringify(body).replace(/[^a-zA-Z0-9_./:+~*\\"\[\]{},-]/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
  const output = await run('opencode', ['api', 'POST', '/api/session', '--data', json], '', cwd);
  const { id, location } = JSON.parse(output).data;
  if (!location?.directory || path.relative(cwd, location.directory)) throw new Error('Unexpected OpenCode directory');
  if (typeof id !== 'string' || !/^ses_[\w-]+$/.test(id)) throw new Error('Invalid session');
  return id;
}

export function interruptOpenCode(id, cwd) {
  return run('opencode', ['api', 'POST', '/api/session/' + id + '/interrupt'], '', cwd);
}
