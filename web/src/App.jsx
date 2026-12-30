import { useEffect, useState } from 'react';
import { Moon02Icon, Sun03Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { getConfig } from './api.js';
import FolderPicker from './components/FolderPicker.jsx';
import SidebarNav from './components/SidebarNav.jsx';
import TerminalView from './components/TerminalView.jsx';

export default function App({ dark, onToggleTheme }) {
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [projectPath, setProjectPath] = useState(null);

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
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">website-cli</span>
          <span className="local-badge">local only</span>
        </div>
        {projectPath && (
          <div className="header-project">
            <span className="project-path" title={projectPath}>
              {projectPath}
            </span>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setProjectPath(null)}>
              Change folder
            </button>
          </div>
        )}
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
      <div className="workspace">
        <SidebarNav />
        <main className={projectPath ? 'app-main terminal-mode' : 'app-main picker-mode'}>
          {projectPath ? (
            <TerminalView token={config.token} cwd={projectPath} />
          ) : (
            <FolderPicker token={config.token} home={config.home} onSelect={setProjectPath} />
          )}
        </main>
      </div>
    </div>
  );
}
