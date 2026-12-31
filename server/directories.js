import { readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const folderDialog = `
  $ErrorActionPreference = 'Stop'
  Add-Type -AssemblyName System.Windows.Forms
  [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
  $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
  $dialog.Description = 'Select a project folder for Termyx'
  $dialog.ShowNewFolderButton = $false
  try {
    if ($dialog.ShowDialog() -eq 'OK') { [Console]::Write($dialog.SelectedPath) }
  } finally { $dialog.Dispose() }
`;

export async function pickProjectFolder() {
  const { stdout } = await promisify(execFile)('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', folderDialog], { windowsHide: true });
  if (!stdout) return null;
  if (!path.isAbsolute(stdout) || !(await stat(stdout)).isDirectory()) {
    throw createError(400, 'Select an existing folder.');
  }
  return path.normalize(stdout);
}

const CONTROL_CHARS = /[\u0000-\u001f]/;
const WINDOWS_INVALID_CHARS = /[<>"|?*\u0000-\u001f]/;

function createError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeRequestedPath(requestedPath, home) {
  if (requestedPath === undefined || requestedPath === null) return home;
  if (typeof requestedPath !== 'string') {
    throw createError(400, 'That folder path is not valid.');
  }

  let value = requestedPath.trim();
  if (
    value.length >= 2 &&
    (value[0] === '"' || value[0] === "'") &&
    value.at(-1) === value[0]
  ) {
    value = value.slice(1, -1).trim();
  }

  if (!value) return home;
  if (value === '~') return home;
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return path.join(home, value.slice(2));
  }

  return value;
}

function assertValidPath(value) {
  const invalid =
    process.platform === 'win32'
      ? WINDOWS_INVALID_CHARS.test(value)
      : CONTROL_CHARS.test(value);
  if (invalid) {
    throw createError(400, 'That folder path contains characters that are not allowed.');
  }
}

function mapError(error) {
  if (error instanceof Error && Number.isInteger(error.status)) return error;

  switch (error?.code) {
    case 'ENOENT':
    case 'ENOTDIR':
      return createError(404, 'Folder not found.');
    case 'EACCES':
    case 'EPERM':
      return createError(403, 'You do not have permission to open that folder.');
    case 'EINVAL':
    case 'ENAMETOOLONG':
    case 'ERR_INVALID_ARG_VALUE':
    case 'ERR_INVALID_ARG_TYPE':
      return createError(400, 'That folder path is not valid.');
    default:
      console.error('Unable to list directories:', error);
      return createError(500, 'Could not open that folder.');
  }
}

export async function listDirectories(requestedPath) {
  try {
    const home = os.homedir();
    const normalized = normalizeRequestedPath(requestedPath, home);
    assertValidPath(normalized);

    const resolved = path.resolve(normalized);
    const info = await stat(resolved);
    if (!info.isDirectory()) {
      throw createError(400, 'That path is not a folder.');
    }

    const entries = await readdir(resolved, { withFileTypes: true });
    const directories = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
      )
      .map((name) => ({ name, path: path.join(resolved, name) }));

    const parentPath = path.resolve(path.dirname(resolved));
    const atRoot =
      process.platform === 'win32'
        ? parentPath.toLowerCase() === resolved.toLowerCase()
        : parentPath === resolved;

    return {
      path: resolved,
      parent: atRoot ? null : parentPath,
      home,
      directories,
    };
  } catch (error) {
    throw mapError(error);
  }
}
