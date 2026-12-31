async function request(url, options, fallback) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('Could not reach the local server.');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 404 && data?.error === 'Not found' && url.startsWith('/api/models/')) {
      throw new Error('Model picker requires an updated server. Save terminal work, restart the server, then reload.');
    }
    const message =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `${fallback} (HTTP ${response.status})`;
    throw new Error(message);
  }

  if (!data || typeof data !== 'object') {
    throw new Error(fallback);
  }

  return data;
}

export function getConfig() {
  return request('/api/config', { headers: { Accept: 'application/json' } }, 'Could not load the app configuration.');
}

export function getModels(token, cli) {
  return request('/api/models/' + cli, {
    headers: { 'x-website-cli-token': token },
  }, 'Could not load models.');
}

export function startOpenCode(token, model, effort, cwd) {
  return request('/api/opencode/session', {
    method: 'POST',
    headers: { 'x-website-cli-token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, effort, cwd }),
  }, 'Could not start OpenCode.');
}

export function pickProjectFolder(token) {
  return request('/api/projects/pick', {
    method: 'POST',
    headers: { 'x-website-cli-token': token },
  }, 'Could not open the folder picker.');
}

export async function* streamAnswer(token, body, signal, onReady) {
  const response = await fetch('/api/answer', {
    method: 'POST',
    headers: { 'x-website-cli-token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    if (response.status === 404) throw new Error('Live answers require the updated server.');
    if (response.status === 413) throw new Error('Message too large. Shorten it and try again.');
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || 'Could not start the answer.');
  }
  onReady?.();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Connection closed before the answer finished.');
      const lines = (pending + value).split('\n');
      pending = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.done) return;
        if (event.text) yield event.text;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
