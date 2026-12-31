import { Fragment, useEffect, useRef, useState } from 'react';
import ComposerView from './components/ComposerView.jsx';
import { LayoutAlignLeftIcon, LayoutAlignRightIcon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { getConfig, pickProjectFolder } from './api.js';
import SidebarNav from './components/SidebarNav.jsx';
import TerminalView from './components/TerminalView.jsx';

function createId() { return Math.random().toString(36).slice(2, 10); }

function initialThreads() {
  let paths = [];
  try {
    const saved = JSON.parse(localStorage.getItem('projects'));
    if (Array.isArray(saved)) paths = saved.filter(path => typeof path === 'string' && path);
  } catch {
    // Storage may be disabled.
  }
  return [null, ...new Set(paths)].map((cwd, index) => ({
    id: createId(), name: 'Session ' + (index + 1), status: 'Ready', cwd,
  }));
}

export default function App({ dark, onToggleTheme }) {
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [threads, setThreads] = useState(initialThreads);
  const nextSession = useRef(threads.length);
  const [active, setActive] = useState(threads[0].id);
  const current = threads.find(item => item.id === active);

  function updateThread(id, changes) {
    setThreads(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
  }

  function saveProjects(items) {
    const paths = new Set(items.map(item => item.cwd).filter(Boolean));
    try {
      localStorage.setItem('projects', JSON.stringify([...paths]));
    } catch {
      // The project is still available until reload.
    }
  }

  function newSession(command, cwd = current?.cwd) {
    const id = createId();
    const name = `Session ${++nextSession.current}`;
    setThreads(items => [...items, command
      ? { id, name, cwd, status: 'Starting', terminal: true, command }
      : { id, name, cwd, status: 'Ready' }]);
    setActive(id);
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
    if (active === id) {
      const index = Math.max(0, Math.min(threads.findIndex(item => item.id === id), next.length - 1));
      setActive(next[index].id);
    }
    setThreads(next);
    saveProjects(next);
  }

  async function addProject() {
    const { path } = await pickProjectFolder(config.token);
    if (!path) return;
    const existing = threads.find(thread => (thread.cwd ?? config.home).toLowerCase() === path.toLowerCase());
    if (existing) {
      setActive(existing.id);
      return true;
    }
    saveProjects([...threads, { cwd: path }]);
    newSession(undefined, path);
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

  return (
    <div className="app">
      <SidebarNav
        collapsed={collapsed}
        onCollapse={() => setCollapsed(true)}
        threads={threads}
        active={active}
        onSelect={setActive}
        onNewSession={newSession}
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
            className="btn btn-secondary view-toggle"
            onClick={() => updateThread(active, {
              terminal: !current.terminal,
              status: current.terminal === undefined ? 'Starting' : current.status,
            })}
          >
            {current.terminal ? 'Composer' : 'Terminal'}
          </button>
          <button
            type="button"
            className="btn btn-secondary theme-toggle"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={onToggleTheme}
          >
            <HugeiconsIcon icon={dark ? Sun03Icon : Moon02Icon} size={18} aria-hidden="true" />
          </button>
        </header>
        <main className="app-main">
          {threads.map(({ id, terminal, command, cwd }) => (
            <Fragment key={id}>
              <ComposerView active={active === id && !terminal} clis={config.clis} token={config.token} cwd={cwd ?? config.home} onLaunch={newSession} />
              {terminal !== undefined && (
                <TerminalView
                  token={config.token}
                  cwd={cwd ?? config.home}
                  command={command}
                  active={active === id && terminal}
                  onStatus={status => updateThread(id, { status })}
                />
              )}
            </Fragment>
          ))}
        </main>
      </div>
    </div>
  );
}
