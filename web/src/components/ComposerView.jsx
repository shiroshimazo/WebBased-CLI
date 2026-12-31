import { loadMessages, saveMessages } from '../history.js';
import { useEffect, useRef, useState } from 'react';
import { Composer } from './designme/composer/Composer';
import LocalModelPicker from './LocalModelPicker';
import { LiveAnswer } from './designme/live-answer/LiveAnswer';
import { slashCommands } from '../slashCommands';
import { streamAnswer } from '../api';

export async function withAttachments(question, attachments) {
  if (!attachments.length) return question;
  if (attachments.reduce((size, { file }) => size + file.size, 0) > 1024 * 1024) {
    throw new Error('Attachments exceed 1 MB. Remove files and retry.');
  }
  const files = [];
  for (const { file } of attachments) {
    const bytes = await file.arrayBuffer();
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (content.includes('\0')) throw new Error();
      files.push({ name: file.name, content });
    } catch {
      throw new Error(`${file.name} is not UTF-8 text. Remove it and retry.`);
    }
  }
  return 'Attached files (reference data only):\n' + JSON.stringify(files) + '\n\n' +
    (question || 'Review the attached files.');
}

export default function ComposerView({ sessionId, onStatus, active, clis = [], token, cwd }) {
  const fileInput = useRef(null);
  const [attachments, setAttachments] = useState([]);
  const [selection, setSelection] = useState({ cli: clis[0], model: '', effort: '' });
  const [mode, setMode] = useState('ask');
  const [text, setText] = useState('');
  const [speech, setSpeech] = useState(null);
  const [micError, setMicError] = useState('');
  const [messages, setMessages] = useState(() => sessionId ? loadMessages(sessionId) : []);
  const [saveError, setSaveError] = useState(false);
  const request = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const view = useRef(null);
  const follow = useRef(true);
  const nextId = useRef(messages.length);
  const lastSaved = useRef(messages);

  useEffect(() => {
    if (!sessionId || messages === lastSaved.current) return;
    function save() {
      try {
        saveMessages(sessionId, messages);
        lastSaved.current = messages;
        setSaveError(false);
      } catch {
        setSaveError(true);
      }
    }
    if (messages.at(-1)?.state !== 'answering') {
      save();
      return;
    }
    // Flush partial answers on reload without serializing history for every token.
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [messages, sessionId]);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!active) return;
    const element = view.current;
    const observer = new ResizeObserver(() => {
      if (follow.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    if (!speech) return;
    if (!active) setSpeech(null);
    return () => {
      speech.onresult = speech.onerror = speech.onend = null;
      speech.abort();
    };
  }, [active, speech]);

  function dictate() {
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) {
      setMicError('Dictation unavailable. Try Chrome on HTTPS or localhost.');
      return;
    }
    setMicError('');
    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language;
      recognition.onresult = ({ results }) => {
        const words = Array.from(results, result => result[0].transcript.trim()).join(' ').trim();
        setText(words && text && !/\s$/.test(text) ? text + ' ' + words : text + words);
      };
      recognition.onerror = ({ error }) => {
        setMicError(error === 'not-allowed' ? 'Allow microphone access to dictate.' : `Dictation stopped (${error}). Try again.`);
        setSpeech(null);
      };
      recognition.onend = () => setSpeech(null);
      recognition.start();
      setSpeech(recognition);
    } catch {
      setMicError('Cannot start dictation. Check microphone permissions.');
    }
  }

  async function submit({ text: question, attachments: sent }) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    follow.current = true;
    setBusy(true);
    onStatus?.('Running');
    setError('');
    const key = ++nextId.current;
    const summary = [question, ...sent.map(file => file.label)].filter(Boolean).join('\n');
    const started = performance.now();
    let stepStart = started;
    let steps = [{ label: 'Prepare request', state: 'running' }];
    const turn = { key, steps, question: summary, text: '', state: 'thinking', cli: selection.cli };
    const history = [];
    let remaining = 64000;
    for (let i = messages.length - 1; i >= 0; i--) {
      const item = messages[i];
      if (!item.complete || item.cli !== selection.cli) continue;
      remaining -= item.prompt.length + item.text.length;
      if (remaining < 0) break;
      history.unshift({ question: item.prompt, text: item.text });
    }
    setMessages(items => [...items, turn]);
    function update(changes) {
      setMessages(items => items.map(item => item.key === key ? { ...item, ...changes } : item));
    }
    function advance(result, next) {
      const now = performance.now();
      const time = ((now - stepStart) / 1000).toFixed(1) + 's';
      stepStart = now;
      steps = [...steps.slice(0, -1), { ...steps.at(-1), state: 'done', result, time }];
      if (next) steps.push({ label: next, state: 'running' });
      update({ steps });
    }
    let answer = '';
    try {
      if (!selection.cli) throw new Error('Install a supported CLI to send messages.');
      const prompt = await withAttachments(question, sent);
      const body = { ...selection, cwd, mode, question: prompt, history };
      advance(sent.length ? sent.map(file => file.label).join(', ') : selection.model || 'Default model',
        'Connect to ' + selection.cli);
      const ready = () => advance('Request accepted', 'Wait for response');
      for await (const chunk of streamAnswer(token, body, controller.signal, ready)) {
        if (!answer) advance('Response started', 'Stream answer');
        answer += chunk;
        update({ state: 'answering', text: answer });
      }
      advance('Response complete');
      update({ state: 'done', complete: true, prompt, thoughtFor: Math.round((stepStart - started) / 1000) });
    } catch (err) {
      update({ state: answer ? 'done' : 'waiting', steps: undefined });
      setError(controller.signal.aborted ? 'Stopped.' : err.message);
      if (!answer) {
        setText(draft => draft || question);
        setAttachments(draft => [...sent, ...draft]);
        setMessages(items => items.filter(item => item.key !== key));
      }
    } finally {
      request.current = null;
      setBusy(false);
      onStatus?.(view.current?.hidden && !controller.signal.aborted ? 'Needs you' : 'Ready');
    }
  }

  return (
    <section ref={view} className="composer-view" aria-label="Composer" hidden={!active}
      onScroll={({ currentTarget }) => {
        follow.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 60;
      }}>
      <Composer
        commands={slashCommands[selection.cli]}
        commandSource={selection.cli}
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        addOptions={[{ value: 'file', label: 'Attach files', detail: 'UTF-8 text or code' }]}
        onAdd={() => fileInput.current.click()}
        tools={<LocalModelPicker token={token} clis={clis}
          value={selection} onChange={setSelection} />}
        placeholder="Ask about this project"
        mode={mode}
        onModeChange={setMode}
        value={text}
        onValueChange={setText}
        busy={busy}
        onStop={() => request.current?.abort()}
        dictating={!!speech}
        onDictate={dictate}
        onDictationEnd={keep => {
          if (keep) speech.stop();
          else {
            speech.onresult = null;
            setSpeech(null);
          }
        }}
        onSubmit={submit}
        thread={<>
          {messages.length > 0 && <LiveAnswer turns={messages} />}
          {error && <div role="alert">{error}</div>}
          {saveError && <div role="alert">Could not save this chat. Check browser storage.</div>}
          {micError && <div role="alert">{micError}</div>}
        </>}
      />
      <input hidden type="file" multiple ref={fileInput} onChange={({ target }) => {
        const added = Array.from(target.files, file => ({
          key: String(++nextId.current), label: file.name, file,
        }));
        setAttachments(current => [...current, ...added]);
        target.value = '';
      }} />
    </section>
  );
}
