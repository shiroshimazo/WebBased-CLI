import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSessions, saveSessions, loadMessages, saveMessages } from './src/history.js';

test('reload keeps sessions, selection and separate chats without replaying commands', t => {
  const data = new Map([['projects', '["C:/work"]']]);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  let index = 0;
  const { threads } = loadSessions(() => String(++index));
  assert.equal(threads[1].cwd, 'C:/work');
  threads.push({ ...threads[1], id: '3', name: 'Review', terminal: true, command: 'codex' });
  threads[1].lastUsed = 123;
  saveSessions(threads, '3', 7);
  saveMessages('3', [{ question: 'Hello', prompt: 'private attachment', text: 'Hi', cli: 'codex', complete: true }]);
  saveMessages('2', [{ question: 'Next', text: 'Partial', state: 'answering' }]);
  const restored = loadSessions();
  assert.equal(restored.active, '3');
  assert.equal(restored.counter, 7);
  assert.equal(restored.threads[1].lastUsed, 123);
  assert.deepEqual(restored.threads[2], { id: '3', name: 'Review', cwd: 'C:/work', status: 'Ready' });
  assert.equal(loadMessages('3')[0].text, 'Hi');
  assert.equal(loadMessages('3')[0].prompt, 'Hello');
  assert.ok(!data.get('chat:3').includes('private attachment'));
  assert.equal(loadMessages('2')[0].state, 'done');
  assert.equal(loadMessages('2')[0].text, 'Partial');
  assert.deepEqual(loadMessages('1'), []);
});
