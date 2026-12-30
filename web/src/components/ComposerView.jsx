import { Fragment, useEffect, useRef, useState } from 'react';
import { Composer } from './designme/composer/Composer';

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
const phrase = 'Tighten the spacing on the plan cards and keep the buttons the same height'.split(' ');

export default function ComposerView({ active }) {
  const [context, setContext] = useState(contexts[0].value);
  const [mode, setMode] = useState('ask');
  const [files, setFiles] = useState([]);
  const [text, setText] = useState('');
  const [dictating, setDictating] = useState(false);
  const [messages, setMessages] = useState([]);
  const firstFrame = useRef(true);
  const nextId = useRef(0);

  useEffect(() => {
    if (!dictating) return;
    let count = 0;
    const timer = setInterval(() => {
      setText(phrase.slice(0, ++count).join(' '));
      if (count === phrase.length) clearInterval(timer);
    }, 220);
    return () => clearInterval(timer);
  }, [dictating]);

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
        dictating={dictating}
        onDictate={() => setDictating(true)}
        onDictationEnd={() => setDictating(false)}
        onSubmit={submit}
        thread={messages.map(message => (
          <Fragment key={message.id}>
            <div className={message.text ? 'dm-bub' : 'dm-cpx-files'}>
              {message.attachments.map(file => <span className="dm-fchip" key={file.key}>{file.label}</span>)}
              {message.text && <div>{message.text}</div>}
            </div>
            <div className="dm-cpx-ag">{message.reply ?? 'Working...'}</div>
          </Fragment>
        ))}
      />
    </section>
  );
}
