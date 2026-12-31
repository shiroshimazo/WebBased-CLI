import { Fragment, useEffect, useRef, useState } from 'react';
import { Composer } from './designme/composer/Composer';
import LocalModelPicker from './LocalModelPicker';

const contexts = [
  { value: 'Pricing v4', detail: 'Figma, 6 frames', icon: 'figma' },
  { value: 'Checkout flow', detail: 'Figma, 4 frames', icon: 'figma' },
  { value: 'Marketing site', detail: 'Code, main branch', icon: 'code' },
];

const samples = {
  file: { label: 'Spacing notes.pdf', icon: 'file-text' },
  figma: { label: 'Pricing / Desktop', icon: 'figma' },
  shot: { label: 'Screenshot 10.42', icon: 'image' },
};

export default function ComposerView({ active, clis = [], token, cwd, onLaunch }) {
  const [context, setContext] = useState(contexts[0].value);
  const [mode, setMode] = useState('ask');
  const [files, setFiles] = useState([]);
  const [text, setText] = useState('');
  const [speech, setSpeech] = useState(null);
  const [micError, setMicError] = useState('');
  const [messages, setMessages] = useState([]);
  const firstFrame = useRef(true);
  const nextId = useRef(0);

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

  function load(file, fail = false) {
    function update(status) {
      setFiles(items => items.map(item => item.key === file.key ? { ...file, status } : item));
    }
    update('loading');
    setTimeout(() => update(fail ? 'error' : 'ready'), 1000);
  }

  function add(kind) {
    const file = { ...samples[kind], key: String(++nextId.current) };
    setFiles(items => [...items, file]);
    load(file, kind === 'figma' && firstFrame.current);
    if (kind === 'figma') firstFrame.current = false;
  }

  function submit(message) {
    const id = ++nextId.current;
    const reply = {
      ask: `Looking at ${context}. I won't change anything.`,
      edit: `I'll make the changes on a new page in ${context}.`,
      plan: `I'll write a plan for ${context} first, then wait for you.`,
    }[mode];
    setMessages(items => [...items.slice(-1), { ...message, id }]);
    setTimeout(() => {
      setMessages(items => items.map(item => item.id === id ? { ...item, reply } : item));
    }, 1700);
  }

  return (
    <section className="composer-view" aria-label="Composer preview" hidden={!active}>
      <Composer
        tools={<LocalModelPicker token={token} cwd={cwd} clis={clis} onLaunch={onLaunch} />}
        contexts={contexts}
        context={context}
        onContextChange={setContext}
        mode={mode}
        onModeChange={setMode}
        value={text}
        onValueChange={setText}
        attachments={files}
        onAttachmentsChange={setFiles}
        onAdd={add}
        onRetry={key => load(files.find(file => file.key === key))}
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
        thread={<>{messages.map(message => (
          <Fragment key={message.id}>
            <div className={message.text ? 'dm-bub' : 'dm-cpx-files'}>
              {message.attachments.map(file => <span className="dm-fchip" key={file.key}>{file.label}</span>)}
              {message.text && <div>{message.text}</div>}
            </div>
            <div className="dm-cpx-ag">{message.reply ?? 'Working...'}</div>
          </Fragment>
        ))}{micError && <div role="alert">{micError}</div>}</>}
      />
    </section>
  );
}
