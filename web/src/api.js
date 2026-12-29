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

export function getDirectories(token, targetPath) {
  const query = targetPath ? `?path=${encodeURIComponent(targetPath)}` : '';
  return request(
    `/api/directories${query}`,
    {
      headers: {
        Accept: 'application/json',
        'X-Website-CLI-Token': token,
      },
    },
    'Could not read that folder.',
  );
}
