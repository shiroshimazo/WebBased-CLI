import { loadSessions, saveSessions } from './history.js';
import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import ComposerView from './components/ComposerView.jsx';
import { LayoutAlignLeftIcon, LayoutAlignRightIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { getConfig, pickProjectFolder } from './api.js';
import SidebarNav from './components/SidebarNav.jsx';
import ProjectPanel from './components/ProjectPanel.jsx';
import { usePanelResize } from './components/usePanelResize.jsx';

function createId() { return Math.random().toString(36).slice(2, 10); }

export default function App({ dark, onToggleTheme }) {
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [rightOpen, setRightOpen] = useState(() => !window.matchMedia('(max-width: 800px)').matches);
  const panel = useRef(null);
  const right = usePanelResize('right');
  const reduceMotion = useReducedMotion();
  const [initial] = useState(() => loadSessions(createId));
  const [threads, setThreads] = useState(initial.threads);
  const nextSession = useRef(initial.counter);
  const [active, setActive] = useState(initial.active);
  const [storageError, setStorageError] = useState(false);
  const current = threads.find(item => item.id === active);

  function updateThread(id, changes) {
    setThreads(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
  }

  useEffect(() => {
    try {
      saveSessions(threads, active, nextSession.current);
    } catch {
      setStorageError(true);
    }
  }, [threads, active]);

  function selectSession(id) {
    setActive(id);
    const lastUsed = Date.now();
    setThreads(items => items.map(item => item.id === id ? {
      ...item, lastUsed, status: item.status === 'Needs you' ? 'Ready' : item.status,
    } : item));
  }

  function newSession(cwd = current?.cwd) {
    const id = createId();
    const name = `Session ${++nextSession.current}`;
    setThreads(items => [...items, { id, name, cwd, status: 'Ready' }]);
    selectSession(id);
  }

  function renameThread(id, name) {
    updateThread(id, { name });
  }

  function deleteThread(id) {
    const remaining = threads.filter(item => item.id !== id);
    let next = remaining;
    if (!remaining.length) {
      next = [{ id: createId(), name: `Session ${++nextSession.current}`, cwd: null, status: 'Ready' }];
    }
    setThreads(next);
    if (active === id) {
      const index = Math.max(0, Math.min(threads.findIndex(item => item.id === id), next.length - 1));
      selectSession(next[index].id);
    }
    try {
      localStorage.removeItem('chat:' + id);
    } catch {
      setStorageError(true);
    }
  }

  async function addProject() {
    const { path } = await pickProjectFolder(config.token);
    if (!path) return;
    const existing = threads.find(thread => (thread.cwd ?? config.home).toLowerCase() === path.toLowerCase());
    if (existing) {
      selectSession(existing.id);
      return true;
    }
    newSession(path);
    return true;
  }

  useEffect(() => {
    let cancelled = false;

    async function loadConfig() {
      setLoading(true);
      setError(null);
      try {
        const next = await getConfig();
        if (!next || typeof next.token !== 'string' || typeof next.home !== 'string') {
          throw new Error('The server returned an unexpected configuration.');
        }
        if (!cancelled) setConfig(next);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the app configuration.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadConfig();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function openTerminal() {
    setRightOpen(true);
    if (window.matchMedia('(max-width: 800px)').matches) setCollapsed(true);
    panel.current?.openTerminal();
  }

  useEffect(() => {
    function shortcut(event) {
      if (!event.ctrlKey || !event.altKey || event.shiftKey || event.code !== 'KeyT' ||
          event.getModifierState('AltGraph') || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      if (!event.repeat) openTerminal();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function retry() {
    setError(null);
    setLoading(true);
    setAttempt((count) => count + 1);
  }

  if (loading) {
    return (
      <div className="app">
        <div className="status-screen" role="status" aria-live="polite">
          <div className="status-card">
            <span className="status-mark" aria-hidden="true">
              &gt;_
            </span>
            <h1 className="status-title">Starting Termyx</h1>
            <p className="status-hint">Connecting to the local server…</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="app">
        <div className="status-screen">
          <div className="status-card" role="alert">
            <span className="status-mark status-mark-error" aria-hidden="true">
              !
            </span>
            <h1 className="status-title">Couldn’t start Termyx</h1>
            <p className="status-hint">{error || 'Could not load the app configuration.'}</p>
            <button type="button" className="btn btn-primary" onClick={retry}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const project = current?.cwd ?? config.home;
  const projects = new Set(threads.map(thread => thread.cwd ?? config.home));

  return (
    <div className="app">
      <SidebarNav
        collapsed={collapsed}
        onCollapse={() => setCollapsed(true)}
        threads={threads}
        active={active}
        onSelect={selectSession}
        onNewSession={newSession}
        onTerminal={openTerminal}
        onAddProject={addProject}
        onRenameThread={renameThread}
        onDeleteThread={deleteThread}
        themeLabel={themeLabel}
        onToggleTheme={onToggleTheme}
      />
      <div className="workspace">
        <header className="app-header">
          <button
            type="button"
            className="nav-row"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-controls="workspace-nav"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <HugeiconsIcon icon={collapsed ? LayoutAlignRightIcon : LayoutAlignLeftIcon} size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="nav-row"
            aria-label={rightOpen ? 'Hide right panel' : 'Show right panel'}
            aria-controls="right-panel"
            aria-expanded={rightOpen}
            onClick={() => setRightOpen(!rightOpen)}
          >
            <HugeiconsIcon icon={LayoutAlignRightIcon} size={18} aria-hidden="true" />
          </button>
        </header>
        {storageError && <div role="alert">Browser storage unavailable or full. Chat history may not be saved.</div>}
        <main className="app-main">
          {threads.map(({ id, cwd }) => (
            <ComposerView key={id} sessionId={id} onStatus={status => updateThread(id, { status })}
              active={active === id} clis={config.clis} token={config.token} cwd={cwd ?? config.home} />
          ))}
        </main>
      </div>
      {rightOpen && right.divider}
      <motion.aside
        id="right-panel"
        aria-label="Right panel"
        inert={!rightOpen}
        initial={false}
        animate={{ '--panel-open': rightOpen ? 1 : 0, '--desktop-width': right.width }}
        transition={reduceMotion || right.dragging ? { duration: 0 } : { type: 'spring', duration: 0.45, bounce: 0.2 }}
      >
        {[...projects].map(cwd => (
          <ProjectPanel key={cwd} ref={cwd === project ? panel : null} cwd={cwd} token={config.token}
            selected={cwd === project} open={rightOpen} />
        ))}
      </motion.aside>
    </div>
  );
}
