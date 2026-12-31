export function loadSessions(createId) {
  let paths = [];
  try {
    const saved = JSON.parse(localStorage.getItem('chatSessions'));
    if (Array.isArray(saved?.threads) && saved.threads.length && saved.threads.every(t =>
      typeof t?.id === 'string' && t.id && typeof t.name === 'string' &&
      (t.cwd == null || typeof t.cwd === 'string'))) {
      const threads = saved.threads.map(({ id, name, cwd, lastUsed }) => ({
        id, name, cwd: cwd ?? null, status: 'Ready',
        ...(Number.isSafeInteger(lastUsed) && { lastUsed }),
      }));
      return { threads, active: threads.find(t => t.id === saved.active)?.id ?? threads[0].id,
        counter: Number.isSafeInteger(saved.counter) ? saved.counter : threads.length };
    }
    const projects = JSON.parse(localStorage.getItem('projects'));
    if (Array.isArray(projects)) paths = projects.filter(path => typeof path === 'string' && path);
  } catch {
    // Start in memory when browser storage is unavailable.
  }
  const threads = [null, ...new Set(paths)].map((cwd, index) => ({
    id: createId(), name: 'Session ' + (index + 1), status: 'Ready', cwd,
  }));
  return { threads, active: threads[0].id, counter: threads.length };
}

export function saveSessions(threads, active, counter) {
  const sessions = threads.map(({ id, name, cwd, lastUsed }) => ({ id, name, cwd, lastUsed }));
  localStorage.setItem('chatSessions', JSON.stringify({ threads: sessions, active, counter }));
}

export function loadMessages(id) {
  try {
    const messages = JSON.parse(localStorage.getItem('chat:' + id));
    if (Array.isArray(messages)) return messages.filter(m =>
      typeof m?.question === 'string' && typeof m.text === 'string'
    ).map((m, index) => ({ ...m, key: index + 1, prompt: m.question, state: 'done' }));
  } catch {
    // Keep the composer usable if storage is blocked or corrupt.
  }
  return [];
}

export function saveMessages(id, messages) {
  // The full prompt can contain private attachment contents.
  const history = messages.map(({ question, text, cli, complete, steps, thoughtFor }) => ({
    question, text: text || 'Response interrupted.', cli, complete,
    steps: complete ? steps : undefined, thoughtFor,
  }));
  localStorage.setItem('chat:' + id, JSON.stringify(history));
}
