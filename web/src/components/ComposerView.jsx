import { useEffect, useRef, useState } from 'react';
import { Composer } from './designme/composer/Composer';
import LocalModelPicker from './LocalModelPicker';
import { LiveAnswer } from './designme/live-answer/LiveAnswer';
import { streamAnswer } from '../api';

export default function ComposerView({ active, clis = [], token, cwd, onLaunch }) {
  const [selection, setSelection] = useState({ cli: clis[0], model: '', effort: '' });
  const [mode, setMode] = useState('ask');
  const [text, setText] = useState('');
  const [speech, setSpeech] = useState(null);
  const [micError, setMicError] = useState('');
  const [messages, setMessages] = useState([]);
  const request = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const view = useRef(null);
  const follow = useRef(true);
  const nextId = useRef(0);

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

  async function submit({ text: question }) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    follow.current = true;
    setBusy(true);
    setError('');
    const key = ++nextId.current;
    const turn = { key, question, text: '', state: 'thinking', cli: selection.cli };
    const history = [];
    let remaining = 64000;
    for (let i = messages.length - 1; i >= 0; i--) {
      const item = messages[i];
      if (!item.complete || item.cli !== selection.cli) continue;
      remaining -= item.question.length + item.text.length;
      if (remaining < 0) break;
      history.unshift({ question: item.question, text: item.text });
    }
    setMessages(items => [...items, turn]);
    function update(changes) {
      setMessages(items => items.map(item => item.key === key ? { ...item, ...changes } : item));
    }
    let answer = '';
    try {
      if (!selection.cli) throw new Error('Install a supported CLI to send messages.');
      const body = { ...selection, cwd, mode, question, history };
      for await (const chunk of streamAnswer(token, body, controller.signal)) {
        answer += chunk;
        update({ state: 'answering', text: answer });
      }
      update({ state: 'done', complete: true });
    } catch (err) {
      update({ state: answer ? 'done' : 'waiting' });
      setError(controller.signal.aborted ? 'Stopped.' : err.message);
      if (!answer) setText(draft => draft || question);
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  return (
    <section ref={view} className="composer-view" aria-label="Composer" hidden={!active}
      onScroll={({ currentTarget }) => {
        follow.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 60;
      }}>
      <Composer
        tools={<LocalModelPicker token={token} cwd={cwd} clis={clis} onLaunch={onLaunch}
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
          {micError && <div role="alert">{micError}</div>}
        </>}
      />
    </section>
  );
}
