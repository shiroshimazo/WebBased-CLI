import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('composer starts empty and hides inactive sessions', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => server.close());
  const { default: ComposerView, launchCommand } = await server.ssrLoadModule('/src/components/ComposerView.jsx');
  const render = (active, clis) => renderToStaticMarkup(createElement(ComposerView, { active, clis }));
  const html = render(true);
  assert.match(html, /aria-label="Message"/);
  assert.match(html, /aria-label="Send" disabled/);
  assert.doesNotMatch(html, /^<section [^>]*hidden|terminal-host/);
  assert.match(render(false), /^<section [^>]*hidden/);
  assert.match(html, /No local CLI found/);
  const picker = render(true, ['claude', 'opencode']);
  assert.match(picker, /role="radiogroup"/);
  assert.match(picker, /Open Claude Code in new terminal/);
  assert.match(picker, /OpenCode/);
  assert.doesNotMatch(picker, /Codex/);
  assert.equal(launchCommand('codex', 'High'), 'codex -c model_reasoning_effort="high"');
  assert.equal(launchCommand('claude', 'Medium'), 'claude --effort medium');
  assert.equal(launchCommand('opencode', 'Default'), 'opencode');
  assert.throws(() => launchCommand('claude', 'Low; echo test'));
});
