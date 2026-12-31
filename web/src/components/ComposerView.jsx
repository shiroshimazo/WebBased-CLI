import { Fragment, useEffect, useRef, useState } from 'react';
import { Composer } from './designme/composer/Composer';
import { usePopover } from './designme/lib/popover';
import { Icon } from './designme/lib/icons';
import { ModelPicker } from './designme/model-picker/ModelPicker';

const providers = [
  { id: 'codex', name: 'Codex', mark: 'C', color: 'var(--dm-pl)', note: 'OpenAI · Default model' },
  { id: 'claude', name: 'Claude Code', mark: 'A', color: 'var(--dm-c1)', note: 'Anthropic · Default model' },
  { id: 'opencode', name: 'OpenCode', mark: 'O', color: 'var(--dm-pm)', note: 'Configured model' },
].map(provider => ({
  ...provider,
  speed: 0, quality: 0, cost: 0,
  speedDetail: 'Speed unknown', qualityDetail: 'Quality unknown', costDetail: 'Cost unknown',
}));

const efforts = [
  { label: 'Default', detail: 'Use CLI settings' },
  { label: 'Low', detail: 'Less reasoning' },
  { label: 'Medium', detail: 'Balanced reasoning' },
  { label: 'High', detail: 'More reasoning' },
];

export function launchCommand(id, effort) {
  if (!providers.some(provider => provider.id === id)) throw new Error('Unknown CLI');
  if (id === 'opencode' || effort === 'Default') return id;
  if (!efforts.some(item => item.label === effort)) throw new Error('Unknown effort');
  const level = effort.toLowerCase();
  return id === 'codex' ? `codex -c model_reasoning_effort="${level}"` : `claude --effort ${level}`;
}

function LocalModelPicker({ clis, onLaunch }) {
  const models = providers.filter(provider => clis.includes(provider.id));
  const [selected, setSelected] = useState(models[0]?.id);
  const [effort, setEffort] = useState('Default');
  const menu = usePopover({ align: 'end' });
  const picked = models.find(model => model.id === selected) ?? models[0];
  const configurable = picked?.id !== 'opencode';
  const level = configurable ? effort : 'Default';
  return (
    <>
      <button {...menu.trigger} type="button" className="dm-chip model-trigger" aria-haspopup="dialog"
        aria-label={picked ? 'Model picker, ' + picked.name : 'Model picker'}>
        <Icon name="cpu" />
        <span>{picked?.name ?? 'Model'}</span>
        <Icon name="chev-d" size="xs" />
      </button>
      <div {...menu.pop} className={menu.pop.className + ' local-picker'} role="dialog" aria-label="Model picker">
        {!picked ? (
          <p role="status">No local CLI found. Add Codex, Claude Code or OpenCode to PATH and restart Termyx.</p>
        ) : (
          <>
            <ModelPicker
              label={null}
              open
              models={models}
              value={picked.id}
              onValueChange={setSelected}
              efforts={configurable ? efforts : efforts.slice(0, 1)}
              effort={level}
              onEffortChange={setEffort}
              note={`Detected ${picked.name} · ${level} thinking`}
            />
            <button type="button" className="btn btn-secondary" onClick={() => { menu.close(); onLaunch(launchCommand(picked.id, level)); }}>
              Open {picked.name} in new terminal
            </button>
          </>
        )}
      </div>
    </>
  );
}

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

export default function ComposerView({ active, clis = [], onLaunch }) {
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
        tools={<LocalModelPicker clis={clis} onLaunch={onLaunch} />}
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
