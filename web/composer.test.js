import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('composer starts empty and hides inactive sessions', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => server.close());
  const { default: ComposerView } = await server.ssrLoadModule('/src/components/ComposerView.jsx');
  const render = active => renderToStaticMarkup(createElement(ComposerView, { active }));
  const html = render(true);
  assert.match(html, /aria-label="Message"/);
  assert.match(html, /aria-label="Send" disabled/);
  assert.doesNotMatch(html, /^<section [^>]*hidden|terminal-host/);
  assert.match(render(false), /^<section [^>]*hidden/);
});
