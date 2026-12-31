import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Analytics03Icon, ArrowRight01Icon, Folder02Icon, Layers01Icon, PlusIcon, Search01Icon, Settings02Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Remold, useConnectorMotion } from '@remold-ui/react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import './sidebar.css';

function folderName(cwd) {
  return cwd ? cwd.split(/[\\/]/).pop() || cwd : 'Home';
}

const threadKey = thread => thread.id ?? thread.name;

function Icon({ icon, anchor }) {
  return (
    <span className="nav-icon" data-rm-anchor={anchor}>
      <HugeiconsIcon icon={icon} size={17} strokeWidth={1.7} aria-hidden="true" />
    </span>
  );
}

function Highlight() {
  return <motion.span className="nav-highlight" layoutId="nav-active" aria-hidden="true" />;
}

function ProjectTree({
  projectName, threads, active, select, trigger, expanded = true,
  onSessionContextMenu, renaming, onRenameChange, onRenameCommit, onRenameCancel,
}) {
  const root = useRef(null);
  const tracking = useConnectorMotion(root);
  const flyout = !trigger;
  const anchor = flyout ? 'menu-folder' : 'folder';

  return (
    <Remold.Connectors ref={root} className="nav-tree" radius={9} gap={3}>
      {trigger ?? (
        <div className="nav-row">
          <Icon icon={Folder02Icon} anchor={anchor} />
          {projectName}
        </div>
      )}
      {expanded && threads.map((thread, index) => {
        const key = threadKey(thread);
        const { name: threadName, status } = thread;
        if (renaming?.id === key) {
          return (
            <motion.div
              key={key}
              className="nav-row nav-page nav-renaming"
              {...tracking}
              data-rm-link={anchor}
              data-rm-line={active === key ? 'lit' : undefined}
            >
              <input
                className="nav-rename"
                aria-label="Session name"
                value={renaming.value}
                autoFocus
                onFocus={e => e.currentTarget.select()}
                onChange={e => onRenameChange(e.target.value)}
                onBlur={onRenameCommit}
                onKeyDown={e => {
                  e.stopPropagation();
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onRenameCancel();
                  }
                }}
              />
            </motion.div>
          );
        }
        return (
          <motion.button
            key={key}
            type="button"
            className="nav-row nav-page"
            {...tracking}
            initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { delay: index * 0.035 } }}
            data-rm-link={anchor}
            data-rm-line={active === key ? 'lit' : undefined}
            aria-current={active === key ? 'page' : undefined}
            onClick={() => select(key)}
            onContextMenu={event => onSessionContextMenu(event, thread)}
          >
            {active === key && (flyout ? <span className="nav-highlight" /> : <Highlight />)}
            <span className="nav-label">{threadName}</span>
            <span className="nav-status" data-status={status}>{status}</span>
          </motion.button>
        );
      })}
    </Remold.Connectors>
  );
}

export default function SidebarNav({
  collapsed, onCollapse, threads, active, onSelect, onNewSession, onAddProject, themeLabel, onToggleTheme,
  onRenameThread, onDeleteThread,
}) {
  const [closed, setClosed] = useState({});
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const projects = [...Map.groupBy(threads, thread => thread.cwd)];
  const [panel, setPanel] = useState('');
  const [query, setQuery] = useState('');
  const dialog = useRef(null);
  const [flyout, setFlyout] = useState(null);
  const timer = useRef();
  const trigger = useRef(null);
  const [menu, setMenu] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const menuRef = useRef(null);
  const renameCancelled = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!menu) return;
    const closeOnPointerDown = event => {
      if (!menuRef.current?.contains(event.target)) setMenu(null);
    };
    const closeOnKeyDown = event => {
      if (event.key === 'Escape') setMenu(null);
    };
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', closeOnPointerDown);
    window.addEventListener('keydown', closeOnKeyDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', closeOnPointerDown);
      window.removeEventListener('keydown', closeOnKeyDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  useEffect(() => {
    if (panel) dialog.current.showModal();
  }, [panel]);

  if (!collapsed && flyout) setFlyout(null);

  function show(button, key) {
    clearTimeout(timer.current);
    trigger.current = button;
    const top = button.getBoundingClientRect().top - 6;
    setFlyout({ key, top: Math.max(8, Math.min(top, window.innerHeight - 160)) });
  }

  function dismiss() {
    clearTimeout(timer.current);
    trigger.current?.focus({ preventScroll: true });
    setFlyout(null);
  }

  function select(thread) {
    setMenu(null);
    if (thread) onSelect(thread);
    else onNewSession();
    setClosed({});
    dialog.current.close();
    if (flyout) dismiss();
    if (window.matchMedia('(max-width: 800px)').matches) onCollapse();
  }

  function openSessionMenu(event, thread) {
    event.preventDefault();
    event.stopPropagation();
    clearTimeout(timer.current);
    setMenu({
      id: threadKey(thread),
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 184)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 92)),
    });
  }

  function startRename(id) {
    const thread = threads.find(item => threadKey(item) === id);
    if (!thread) return;
    renameCancelled.current = false;
    setMenu(null);
    setRenaming({ id, value: thread.name, original: thread.name });
  }

  function renameChange(value) {
    setRenaming(current => (current ? { ...current, value } : current));
  }

  function commitRename() {
    if (renameCancelled.current) {
      renameCancelled.current = false;
      return;
    }
    if (!renaming) return;
    const value = renaming.value.trim();
    if (value && value !== renaming.original) onRenameThread?.(renaming.id, value);
    setRenaming(null);
  }

  function cancelRename() {
    renameCancelled.current = true;
    setRenaming(null);
  }

  function deleteSession(id) {
    setMenu(null);
    onDeleteThread?.(id);
  }

  function action(name, icon) {
    const newSession = name === 'New Session';
    return (
      <button
        className={newSession ? 'nav-row nav-new-session' : 'nav-row'}
        type="button"
        aria-label={name}
        title={collapsed ? name : undefined}
        onClick={() => {
          if (newSession) return select();
          setQuery('');
          setPanel(name);
        }}
      >
        <Icon icon={icon} />
        <span className="nav-label">{name}</span>
      </button>
    );
  }

  async function addProject() {
    setPicking(true);
    setError('');
    try {
      if (await onAddProject()) setClosed({});
    } catch (err) {
      setError(err.message);
    } finally {
      setPicking(false);
    }
  }

  const matches = threads.filter(({ name: thread, cwd }) =>
    (folderName(cwd) + ' ' + thread).toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <MotionConfig transition={{ type: 'spring', duration: 0.45, bounce: 0.2 }} reducedMotion="user">
      <motion.nav
        id="workspace-nav"
        className="sidebar"
        aria-label="Workspace"
        data-collapsed={collapsed}
        initial={false}
        animate={{ width: collapsed ? 56 : 230 }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          if (menu) { setMenu(null); return; }
          if (flyout) dismiss();
          else if (window.matchMedia('(max-width: 800px)').matches) onCollapse();
        }}
      >
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Termyx</span>
        </div>
        {action('New Session', PlusIcon)}
        {action('Search', Search01Icon)}
        {!collapsed && (
          <>
            <h2 className="nav-heading"><span>Needs you</span></h2>
            <p className="nav-empty">No pending requests</p>
          </>
        )}
        <h2 className="nav-heading">
          <span>Projects</span>
          <button className="nav-add-project" type="button" aria-label="Add project" title="Add project" disabled={picking} onClick={addProject}>
            <HugeiconsIcon icon={PlusIcon} size={18} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </h2>
        {error && <p className="nav-empty" role="alert">{error}</p>}
        {projects.map(([cwd, projectThreads], index) => {
          const projectName = folderName(cwd);
          const projectKey = 'project-' + index;
          const expanded = !collapsed && !closed[projectKey];
          const showing = flyout?.key === projectKey;
          const isCurrent = projectThreads.some(thread => threadKey(thread) === active);
          const reveal = event => show(event.currentTarget, projectKey);
          return (
            <motion.div
              key={projectKey}
              layout="position"
              className="nav-project"
              onBlur={(event) => {
                if (showing && !menu && !event.currentTarget.contains(event.relatedTarget)) setFlyout(null);
              }}
              onPointerEnter={() => clearTimeout(timer.current)}
              onPointerLeave={() => {
                if (showing && !menu && !renaming) timer.current = setTimeout(() => setFlyout(null), 140);
              }}
            >
              <ProjectTree
                threads={projectThreads}
                projectName={projectName}
                active={active}
                select={select}
                expanded={expanded}
                onSessionContextMenu={openSessionMenu}
                renaming={renaming}
                onRenameChange={renameChange}
                onRenameCommit={commitRename}
                onRenameCancel={cancelRename}
                trigger={
                  <button
                    type="button"
                    className="nav-row"
                    title={cwd ?? projectName}
                    aria-label={projectName}
                    aria-expanded={expanded || showing}
                    onPointerEnter={collapsed ? reveal : undefined}
                    onFocus={collapsed ? reveal : undefined}
                    onClick={collapsed ? reveal : () => setClosed({ ...closed, [projectKey]: expanded })}
                  >
                    {!expanded && isCurrent && <Highlight />}
                    {collapsed && !showing && <motion.span layoutId={projectKey} className="nav-tile" />}
                    <Icon icon={Folder02Icon} anchor="folder" />
                    <span className="nav-label">{projectName}</span>
                    {!collapsed && <HugeiconsIcon icon={ArrowRight01Icon} className="nav-arrow" size={14} aria-hidden="true" />}
                  </button>
                }
              />
              <AnimatePresence>
                {showing && (
                  <motion.div
                    role="group"
                    aria-label={projectName}
                    layoutId={projectKey}
                    className="nav-flyout"
                    style={{ top: flyout.top }}
                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    onPointerEnter={() => clearTimeout(timer.current)}
                  >
                    <ProjectTree
                      projectName={projectName}
                      threads={projectThreads}
                      active={active}
                      select={select}
                      onSessionContextMenu={openSessionMenu}
                      renaming={renaming}
                      onRenameChange={renameChange}
                      onRenameCommit={commitRename}
                      onRenameCancel={cancelRename}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
        <h2 className="nav-heading nav-tools"><span>Tools</span></h2>
        {action('Skills and MCP', Layers01Icon)}
        {action('Usage', Analytics03Icon)}
        <h2 className="nav-heading"><span>Account</span></h2>
        {action('Settings', Settings02Icon)}
        <dialog ref={dialog} className="nav-dialog" aria-labelledby="panel-title" onClose={() => setPanel('')} onKeyDown={(event) => event.stopPropagation()}>
          <h2 id="panel-title">{panel}</h2>
          {panel === 'Search' && (
            <>
              <input type="search" autoFocus aria-label="Search projects and threads" placeholder="Search projects and threads"
                value={query} onChange={(event) => setQuery(event.target.value)} />
              {!matches.length && <p>No matching projects or threads.</p>}
              {matches.map(thread => (
                <button className="nav-row" key={threadKey(thread)} type="button" onClick={() => select(threadKey(thread))} title={thread.cwd}>{folderName(thread.cwd)} / {thread.name}</button>
              ))}
            </>
          )}
          {panel === 'Skills and MCP' && <p>This local terminal has no agent connected. Skills and MCP servers are unavailable.</p>}
          {panel === 'Usage' && <p>Usage limits are unavailable for local terminals.</p>}
          {panel === 'Settings' && (
            <>
              <button className="btn btn-secondary" type="button" onClick={onToggleTheme}>{themeLabel}</button>
              <p>Press Esc to dismiss menus. API keys and models require an agent connection.</p>
            </>
          )}
          <form method="dialog"><button className="btn btn-secondary">Close</button></form>
        </dialog>
      </motion.nav>
      {menu && createPortal(
        <div ref={menuRef} className="nav-menu" role="menu" aria-label="Session options" style={{ left: menu.x, top: menu.y }}>
          <button type="button" role="menuitem" className="nav-menu-item" onClick={() => startRename(menu.id)}>Rename</button>
          <button type="button" role="menuitem" className="nav-menu-item nav-menu-delete" onClick={() => deleteSession(menu.id)}>Delete session</button>
        </div>,
        document.body
      )}
    </MotionConfig>
  );
}
