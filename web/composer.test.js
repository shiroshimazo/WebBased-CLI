import { matchCommands, slashCommands } from './src/slashCommands.js';
import assert from 'node:assert/strict';
import { launchCommand } from './src/launchCommand.js';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('composer starts empty and hides inactive sessions', async (t) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => server.close());
  const { default: ComposerView, withAttachments } = await server.ssrLoadModule('/src/components/ComposerView.jsx');
  const files = [{ file: new File(['hello ??'], 'notes.txt') }];
  assert.equal(await withAttachments('ask', []), 'ask');
  const prompt = await withAttachments('', files);
  assert.match(prompt, /notes.txt.*hello ??/);
  assert.match(prompt, /Review the attached files/);
  await assert.rejects(withAttachments('', [{ file: new File([new Uint8Array([0])], 'binary') }]), /UTF-8/);
  const render = (active, clis) => renderToStaticMarkup(createElement(ComposerView, { active, clis }));
  const html = render(true);
  assert.match(html, /aria-label="Attach"/);
  assert.match(html, /type="file" multiple/);
  assert.match(html, /aria-label="Message"/);
  assert.match(html, /aria-label="Send" disabled/);
  assert.doesNotMatch(html, /^<section [^>]*hidden|terminal-host/);
  assert.match(render(false), /^<section [^>]*hidden/);
  assert.match(html, /No local CLI found/);
  const picker = render(true, ['claude', 'opencode']);
  assert.match(picker, /aria-expanded="false"[^>]*aria-haspopup="dialog"[^>]*aria-label="Model picker, Claude"/);
  assert.ok(picker.indexOf('model-trigger') < picker.indexOf('aria-label="Dictate"'));
  assert.match(picker, /role="radiogroup"/);
  assert.doesNotMatch(picker, /in new terminal/);
  assert.match(picker, /OpenCode/);
  assert.doesNotMatch(picker, /Codex/);
  assert.equal(launchCommand('codex', 'test', 'high'), 'codex --model "test" -c model_reasoning_effort="high"');
  assert.equal(launchCommand('claude', 'default', 'medium'), 'claude --effort medium');
  assert.equal(launchCommand('opencode'), 'opencode');
  assert.throws(() => launchCommand('claude', 'Low; echo test'));
});

test('sidebar groups sessions by full project path', async t => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => server.close());
  const { default: SidebarNav, sortSessions, sessionRanks, orderedSessions } = await server.ssrLoadModule('/src/components/SidebarNav.jsx');
  const threads = ['C:/work/app', 'D:/work/app', 'C:/work/app'].map((cwd, i) => ({ cwd, name: 'Session ' + i }));
  const html = renderToStaticMarkup(createElement(SidebarNav, { threads, active: 'Session 2', collapsed: false }));
  assert.match(html, /aria-label="Add project"/);
  assert.match(html, /role="separator"[^>]*aria-valuemin="230"[^>]*aria-valuemax="350"[^>]*aria-valuenow="230"/);
  assert.match(html, /ew-resize/);
  const collapsed = renderToStaticMarkup(createElement(SidebarNav, { threads, collapsed: true }));
  assert.doesNotMatch(collapsed, /aria-label="Resize sidebar"/);
  const { usePanelResize } = await server.ssrLoadModule('/src/components/usePanelResize.jsx');
  function RightDivider() {
    return usePanelResize('right').divider;
  }
  const right = renderToStaticMarkup(createElement(RightDivider));
  assert.match(right, /aria-controls="right-panel"[^>]*aria-valuemin="200"[^>]*aria-valuemax="400"/);
  assert.match(html, /aria-label="Terminal"/);
  assert.equal(html.match(/aria-label="app"/g).length, 2);
  assert.equal(html.match(/aria-label="Sort sessions in app"/g).length, 2);
  assert.equal(html.match(/aria-label="New session in app"/g).length, 2);
  const sessions = [{ lastUsed: 3 }, { lastUsed: 1, status: 'Needs you' }, { lastUsed: 2 }];
  assert.deepEqual(sortSessions(sessions).map(s => s.lastUsed), [3, 2, 1]);
  assert.deepEqual(sortSessions(sessions, 'Needs you first').map(s => s.lastUsed), [1, 3, 2]);
  const ranks = new Map([['second', 0], ['first', 1]]);
  const selected = [{ id: 'first', lastUsed: 4 }, { id: 'second', lastUsed: 3 }];
  const creationOrder = sessionRanks(selected, 'Newest first');
  assert.deepEqual(orderedSessions([...selected, { id: 'third' }], creationOrder).map(s => s.id), ['first', 'second', 'third']);
  assert.deepEqual(orderedSessions(selected, ranks).map(s => s.id), ['second', 'first']);
  assert.ok(html.indexOf('Session 2') < html.indexOf('D:/work/app'));
  assert.match(html, /aria-current="page"/);
});

test('project panel opens independent terminals and returns to the launcher after closing the last tab', async t => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false }, appType: 'custom', ssr: { noExternal: [/^@xterm\//] },
  });
  t.after(() => server.close());
  const { default: ProjectPanel, terminalTabs } = await server.ssrLoadModule('/src/components/ProjectPanel.jsx');
  const html = renderToStaticMarkup(createElement(ProjectPanel, { selected: true, open: true, cwd: 'C:/work' }));
  assert.match(html, /aria-label="Add tab"/);
  assert.match(html, /role="menuitem"[^>]*><svg[^]*?Terminal/);
  let state = { tabs: [], next: 1 };
  const send = (type, id) => { state = terminalTabs(state, { type, id }); };
  send('open');
  send('open');
  assert.equal(state.active, 2);
  send('select', 1);
  assert.equal(state.active, 1);
  send('close', 1);
  assert.equal(state.active, 2);
  send('close', 2);
  assert.equal(state.tabs.length, 0);
  assert.equal(state.active, undefined);
});

test('slash suggestions follow the selected CLI and only match a leading command', () => {
  for (const [cli, commands] of Object.entries(slashCommands)) {
    assert.equal(new Set(commands).size, commands.length);
    assert.deepEqual(matchCommands(commands, '/'), commands);
    assert.deepEqual(matchCommands(commands, '/mod'), [cli === 'opencode' ? 'models' : 'model']);
    assert.deepEqual(matchCommands(commands, 'path/to'), []);
    assert.deepEqual(matchCommands(commands, '/model '), []);
  }
  assert.deepEqual(matchCommands(slashCommands.claude, '/cos'), ['cost']);
  assert.deepEqual(matchCommands(slashCommands.codex, '/cos'), []);
  assert.deepEqual(matchCommands(undefined, '/'), []);
});

test('live answers show the Thinking trace while streaming and a timed summary when done', async t => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  t.after(() => server.close());
  const { LiveAnswer } = await server.ssrLoadModule('/src/components/designme/live-answer/LiveAnswer.tsx');
  const render = state => renderToStaticMarkup(createElement(LiveAnswer, { turns: [{
    state, text: 'Response text', thoughtFor: 5,
    steps: [{ label: 'Stream answer', state: state === 'done' ? 'done' : 'running' }],
  }] }));
  assert.match(render('thinking'), /dm-tk-title[^>]*>Thinking/);
  const streaming = render('answering');
  assert.match(streaming, /data-style="soft"[^>]*class="dm-tk /);
  assert.match(streaming, /Stream answer/);
  assert.match(streaming.replace(/<[^>]+>/g, ''), /Response text/);
  assert.match(render('done'), /Answer ready.*5s/);
});
