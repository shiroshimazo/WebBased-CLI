import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pty from 'node-pty';
import { WebSocket } from 'ws';

const TERMINAL_NAME = 'xterm-256color';
const COLS = { min: 2, max: 500, fallback: 80 };
const ROWS = { min: 2, max: 300, fallback: 24 };

function clampDimension(value, { min, max, fallback }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function resolveProjectFolder(cwd) {
  if (typeof cwd !== 'string' || cwd.trim() === '') return null;

  let target = cwd;
  if (target === '~') {
    target = os.homedir();
  } else if (target.startsWith('~/') || target.startsWith('~\\')) {
    target = path.join(os.homedir(), target.slice(2));
  }

  const resolved = path.resolve(target);
  try {
    return fs.statSync(resolved).isDirectory() ? resolved : null;
  } catch {
    return null;
  }
}

function send(ws, frame) {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(frame));
  } catch {
    // Ignore send failures; the close and error handlers tear the session down.
  }
}

function closeSocket(ws, code) {
  try {
    ws.close(code);
  } catch {
    // Socket is already closed, closing, or never finished connecting.
  }
}

export function attachTerminal(ws, { cwd, cols, rows } = {}) {
  const resolvedCwd = resolveProjectFolder(cwd);
  if (!resolvedCwd) {
    send(ws, { type: 'error', message: 'Project folder not found.' });
    closeSocket(ws, 1008);
    return;
  }

  const isWindows = process.platform === 'win32';
  const shell = isWindows ? 'powershell.exe' : process.env.SHELL || '/bin/bash';
  const args = isWindows ? ['-NoLogo'] : [];

  let term;
  let exited = false;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (exited) return;
    try {
      term.kill();
    } catch {
      // The pty is already gone.
    }
  };

  try {
    term = pty.spawn(shell, args, {
      name: TERMINAL_NAME,
      cols: clampDimension(cols, COLS),
      rows: clampDimension(rows, ROWS),
      cwd: resolvedCwd,
      env: { ...process.env, TERM: TERMINAL_NAME, COLORTERM: 'truecolor' },
      useConptyDll: isWindows,
    });
  } catch (err) {
    send(ws, { type: 'error', message: 'Could not start terminal: ' + err.message });
    closeSocket(ws, 1011);
    return;
  }

  if (ws.readyState !== WebSocket.OPEN) {
    cleanup();
    return;
  }

  term.onData((data) => {
    send(ws, { type: 'output', data });
  });

  term.onExit(({ exitCode, signal }) => {
    if (exited) return;
    exited = true;
    send(ws, { type: 'exit', exitCode, signal: signal ?? 0 });
    cleanup();
    closeSocket(ws, 1000);
  });

  ws.on('message', (raw) => {
    let frame;
    try {
      frame = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!frame || typeof frame !== 'object' || exited) return;

    if (frame.type === 'input') {
      if (typeof frame.data !== 'string' || frame.data.length === 0) return;
      try {
        term.write(frame.data);
      } catch {
        // Ignore writes to a pty that is shutting down.
      }
    } else if (frame.type === 'resize') {
      try {
        term.resize(clampDimension(frame.cols, COLS), clampDimension(frame.rows, ROWS));
      } catch {
        // The pty has exited or is shutting down.
      }
    }
  });

  ws.on('close', cleanup);
  ws.on('error', cleanup);
}
