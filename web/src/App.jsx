import { useEffect, useState } from 'react';
import { LayoutAlignLeftIcon, LayoutAlignRightIcon, Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { getConfig } from './api.js';
import SidebarNav from './components/SidebarNav.jsx';
import TerminalView from './components/TerminalView.jsx';

export default function App({ dark, onToggleTheme }) {
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [threads, setThreads] = useState([{ name: 'Add Supplier page', status: 'Starting' }]);
  const [active, setActive] = useState(threads[0].name);

  function newSession() {
    const name = `Session ${threads.length + 1}`;
    setThreads([...threads, { name, status: 'Starting' }]);
    setActive(name);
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
            <h1 className="status-title">Starting website-cli</h1>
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
            <h1 className="status-title">Couldn’t start website-cli</h1>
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
            className="btn btn-secondary theme-toggle"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={onToggleTheme}
          >
            <HugeiconsIcon icon={dark ? Sun03Icon : Moon02Icon} size={18} aria-hidden="true" />
          </button>
        </header>
        <main className="app-main">
          {threads.map(({ name }) => (
            <TerminalView
              key={name}
              token={config.token}
              cwd={config.home}
              active={active === name}
              onStatus={(status) => setThreads((items) => items.map((item) =>
                item.name === name ? { ...item, status } : item
              ))}
            />
          ))}
        </main>
      </div>
    </div>
  );
}
