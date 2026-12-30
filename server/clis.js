import { access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';

export async function detectClis(searchPath = process.env.PATH ?? '') {
  const folders = searchPath.split(path.delimiter)
    .map(folder => folder.replace(/^"(.*)"$/, '$1'))
    .filter(path.isAbsolute);
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', '.ps1', '.com'] : [''];
  const found = await Promise.all(['codex', 'claude', 'opencode'].map(async name => {
    for (const folder of folders) {
      for (const extension of extensions) {
        const file = path.join(folder, name + extension);
        try {
          if (!(await stat(file)).isFile()) continue;
          await access(file, constants.X_OK);
          return name;
        } catch {
          // Missing or inaccessible PATH entry. Keep searching.
        }
      }
    }
  }));
  return found.filter(Boolean);
}
