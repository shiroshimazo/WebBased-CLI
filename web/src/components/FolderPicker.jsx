import { useCallback, useEffect, useRef, useState } from 'react';
import { getDirectories } from '../api.js';

export default function FolderPicker({ token, home, onSelect }) {
  const [data, setData] = useState(null);
  const [inputValue, setInputValue] = useState(home);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestRef = useRef(0);

  const browse = useCallback(
    async (targetPath) => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setError(null);

      try {
        const result = await getDirectories(token, targetPath);
        if (requestId !== requestRef.current) return;
        setData(result);
        setInputValue(result.path);
      } catch (err) {
        if (requestId !== requestRef.current) return;
        setError(err instanceof Error ? err.message : 'Could not read that folder.');
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    browse(home);
    return () => {
      requestRef.current += 1;
    };
  }, [browse, home]);

  function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    const target = inputValue.trim();
    if (!target) {
      setError('Enter a folder path to open.');
      return;
    }
    browse(target);
  }

  function goUp() {
    if (data?.parent) browse(data.parent);
  }

  function openCurrentFolder() {
    if (data) onSelect(data.path);
  }

  const count = data ? data.directories.length : null;
  const countLabel = count === null ? 'No folder loaded' : `${count} ${count === 1 ? 'folder' : 'folders'}`;

  return (
    <section className="picker-card" aria-labelledby="folder-picker-title">
      <p className="picker-eyebrow">Local workspace</p>
      <h1 id="folder-picker-title" className="picker-title">
        Open a project folder
      </h1>
      <p className="picker-help">Pick a folder on this computer. Your terminal session will start in that folder.</p>

      <div className="path-bar">
        <div className="path-actions">
          <button type="button" className="btn btn-secondary" onClick={() => browse(home)} disabled={loading}>
            Home
          </button>
          <button type="button" className="btn btn-secondary" onClick={goUp} disabled={loading || !data?.parent}>
            Up
          </button>
        </div>
        <form className="path-form" onSubmit={handleSubmit}>
          <input
            className="path-input"
            type="text"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            aria-label="Folder path"
            placeholder="Enter a folder path"
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-secondary" disabled={loading}>
            Go
          </button>
        </form>
      </div>

      {error && (
        <div className="picker-error" role="alert">
          <svg className="picker-error-icon" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 6.2v4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="10" cy="13.6" r="1" fill="currentColor" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      <div className="folder-panel" aria-busy={loading}>
        {loading ? (
          <div className="folder-state" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>Loading folders…</span>
          </div>
        ) : data && data.directories.length > 0 ? (
          <ul className="folder-list" aria-label="Folders">
            {data.directories.map((directory) => (
              <li key={directory.path}>
                <button type="button" className="folder-row" onClick={() => browse(directory.path)} title={directory.path}>
                  <svg className="folder-icon" viewBox="0 0 20 20" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M2.5 5.25c0-.97.78-1.75 1.75-1.75h3.2c.43 0 .85.16 1.17.46l1.29 1.2c.14.14.33.21.52.21h5.32c.97 0 1.75.78 1.75 1.75v7.13c0 .97-.78 1.75-1.75 1.75H4.25a1.75 1.75 0 0 1-1.75-1.75V5.25Z"
                    />
                  </svg>
                  <span className="folder-name">{directory.name}</span>
                  <svg className="folder-chevron" viewBox="0 0 16 16" aria-hidden="true">
                    <path
                      d="M6 3.25 10.75 8 6 12.75"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        ) : data ? (
          <div className="folder-state">No folders here.</div>
        ) : (
          <div className="folder-state">Use Home or enter a path above to browse folders.</div>
        )}
      </div>

      <footer className="picker-footer">
        <span className="folder-count" aria-live="polite">
          {countLabel}
        </span>
        <button type="button" className="btn btn-primary" onClick={openCurrentFolder} disabled={!data || loading}>
          Open this folder
        </button>
      </footer>
    </section>
  );
}
