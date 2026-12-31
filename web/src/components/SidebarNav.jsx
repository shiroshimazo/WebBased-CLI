import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Analytics03Icon, ArrowDown01Icon, ArrowHorizontalIcon, ArrowRight01Icon, ComputerTerminal01Icon, FilterMailIcon, Folder02Icon, Layers01Icon, PlusIcon, Search01Icon, Settings02Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Remold, useConnectorMotion } from '@remold-ui/react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import './sidebar.css';

const minWidth = 230;
const maxWidth = 350;
const clampWidth = width => Math.max(minWidth, Math.min(maxWidth, Math.round(width)));
const arrow = ArrowHorizontalIcon.map(([, path]) => path.d).join(' ');
const cursorSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke-linecap="round">
  <path d="${arrow}" stroke="white" stroke-width="4"/><path d="${arrow}" stroke="#18181b" stroke-width="1.75"/>
</svg>`;
const resizeCursor = `url("data:image/svg+xml,${encodeURIComponent(cursorSvg)}") 12 12, ew-resize`;

function folderName(cwd) {
  return cwd ? cwd.split(/[\\/]/).pop() || cwd : 'Home';
}

const threadKey = thread => thread.id ?? thread.name;
const sortOptions = ['Last used', 'Newest first', 'Needs you first'];

export function sortSessions(threads, order = 'Last used') {
  const newest = threads.toReversed();
  return newest.sort((a, b) => {
    if (order === 'Needs you first') {
      const priority = Number(b.status === 'Needs you') - Number(a.status === 'Needs you');
      if (priority) return priority;
    }
    return (b.lastUsed ?? 0) - (a.lastUsed ?? 0);
  });
}

export function sessionRanks(threads, order) {
  if (order === 'Newest first') return null;
  return new Map(sortSessions(threads, order).map((thread, index) => [threadKey(thread), index]));
}

export function orderedSessions(sessions, ranks) {
  if (ranks === null) return sessions;
  // New sessions appear first. Opening a session only moves the connector.
  return sessions.toReversed().sort((a, b) =>
    (ranks.get(threadKey(a)) ?? -1) - (ranks.get(threadKey(b)) ?? -1));
}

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
  projectName, threads, active, select, trigger, actions, expanded = true,
  onSessionContextMenu, renaming, onRenameChange, onRenameCommit, onRenameCancel,
}) {
  const root = useRef(null);
  const tracking = useConnectorMotion(root);
  const flyout = !trigger;
  const anchor = flyout ? 'menu-folder' : 'folder';

  return (
    <Remold.Connectors ref={root} className="nav-tree" radius={9} gap={3}>
      <div className="nav-project-header">
        {trigger ?? (
          <div className="nav-row">
            <Icon icon={Folder02Icon} anchor={anchor} />
            <span className="nav-label">{projectName}</span>
          </div>
        )}
        {actions}
      </div>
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
  collapsed, onCollapse, threads, active, onSelect, onNewSession, onTerminal, onAddProject, themeLabel, onToggleTheme,
  onRenameThread, onDeleteThread,
}) {
  const [closed, setClosed] = useState({});
  const [width, setWidth] = useState(minWidth);
  const [drag, setDrag] = useState(null);
  const [initialRanks] = useState(() => sessionRanks(threads));
  const [orders, setOrders] = useState({});
  const pending = threads.filter(thread => thread.status === 'Needs you');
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
      if (!menuRef.current?.contains(event.target) && !menu.trigger?.contains(event.target)) setMenu(null);
    };
    const closeOnKeyDown = event => {
      if (event.key === 'Escape') {
        menu.trigger?.focus();
        setMenu(null);
      }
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

  function select(thread, cwd) {
    setMenu(null);
    if (thread) onSelect(thread);
    else onNewSession(cwd);
    if (cwd === undefined) setClosed({});
    else setClosed({ ...closed, ['project-' + cwd]: false });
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
          if (name === 'Terminal') return onTerminal();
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
        animate={{ width: collapsed ? 56 : width }}
        transition={drag ? { duration: 0 } : undefined}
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
            {pending.length ? pending.map(thread => (
              <button key={thread.id} type="button" className="nav-row" onClick={() => select(thread.id)}>
                <span className="nav-label">{folderName(thread.cwd)} / {thread.name}</span>
              </button>
            )) : <p className="nav-empty">No pending requests</p>}
          </>
        )}
        <h2 className="nav-heading">
          <span>Projects</span>
          <button className="nav-add-project" type="button" aria-label="Add project" title="Add project" disabled={picking} onClick={addProject}>
            +
          </button>
        </h2>
        {error && <p className="nav-empty" role="alert">{error}</p>}
        {projects.map(([cwd, sessions]) => {
          const projectName = folderName(cwd);
          const projectKey = 'project-' + cwd;
          const order = orders[projectKey];
          const projectThreads = orderedSessions(sessions, order ? order.ranks : initialRanks);
          const sorting = menu?.projectKey === projectKey;
          const actions = (
            <>
              <button type="button" className="nav-project-action" title="Sort sessions"
                aria-label={'Sort sessions in ' + projectName} aria-expanded={sorting} aria-haspopup="menu"
                onClick={event => {
                  const button = event.currentTarget;
                  const { right, bottom } = button.getBoundingClientRect();
                  setMenu(sorting ? null : {
                    projectKey, trigger: button, x: Math.max(8, right - 176),
                    y: Math.max(8, Math.min(bottom + 4, window.innerHeight - 120)),
                  });
                }}>
                <HugeiconsIcon icon={FilterMailIcon} size={15} aria-hidden="true" />
              </button>
              <button type="button" className="nav-project-action" title="New session"
                aria-label={'New session in ' + projectName} onClick={() => select(null, cwd)}>
                <HugeiconsIcon icon={PlusIcon} size={15} aria-hidden="true" />
              </button>
            </>
          );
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
                actions={!collapsed && actions}
                onSessionContextMenu={openSessionMenu}
                renaming={renaming}
                onRenameChange={renameChange}
                onRenameCommit={commitRename}
                onRenameCancel={cancelRename}
                trigger={
                  <button
                    type="button"
                    className="nav-row nav-project-toggle"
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
                    {!collapsed && <HugeiconsIcon icon={expanded ? ArrowDown01Icon : ArrowRight01Icon} className="nav-arrow" size={12} aria-hidden="true" />}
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
                      actions={actions}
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
        {action('Terminal', ComputerTerminal01Icon)}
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
      {!collapsed && (
        <div
          className="sidebar-divider"
          role="separator"
          aria-label="Resize sidebar"
          aria-orientation="vertical"
          aria-controls="workspace-nav"
          aria-valuemin={minWidth}
          aria-valuemax={maxWidth}
          aria-valuenow={width}
          title="Drag to resize or click to toggle sidebar width"
          tabIndex={0}
          style={{ cursor: resizeCursor }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            setDrag({ x: event.clientX, width });
          }}
          onPointerMove={event => {
            if (drag && event.currentTarget.hasPointerCapture(event.pointerId)) {
              const delta = event.clientX - drag.x;
              if (!drag.moved && Math.abs(delta) < 3) return;
              if (!drag.moved) setDrag({ ...drag, moved: true });
              setWidth(clampWidth(drag.width + delta));
            }
          }}
          onPointerUp={event => {
            if (drag && !drag.moved && event.isPrimary && Math.abs(event.clientX - drag.x) < 3) {
              setWidth(drag.width === maxWidth ? minWidth : maxWidth);
            }
          }}
          onLostPointerCapture={() => setDrag(null)}
          onKeyDown={event => {
            const sizes = { ArrowLeft: width - 10, ArrowRight: width + 10, Home: minWidth, End: maxWidth };
            if (!Object.hasOwn(sizes, event.key)) return;
            event.preventDefault();
            setWidth(clampWidth(sizes[event.key]));
          }}
        />
      )}
      {menu && createPortal(
        <div ref={menuRef} className="nav-menu" role="menu" aria-label={menu.projectKey ? 'Sort sessions' : 'Session options'}
          style={{ left: menu.x, top: menu.y }}
          onBlur={event => {
            if (event.relatedTarget && event.relatedTarget !== menu.trigger && !event.currentTarget.contains(event.relatedTarget)) setMenu(null);
          }}
          onKeyDown={event => {
            const { target, currentTarget, key } = event;
            if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
            event.preventDefault();
            const next = key === 'ArrowDown'
              ? target.nextElementSibling ?? currentTarget.firstElementChild
              : target.previousElementSibling ?? currentTarget.lastElementChild;
            next.focus();
          }}>
          {menu.projectKey ? sortOptions.map(option => {
            const checked = (orders[menu.projectKey]?.option ?? sortOptions[0]) === option;
            return (
              <button key={option} type="button" role="menuitemradio" aria-checked={checked} autoFocus={checked}
                className="nav-menu-item" onClick={() => {
                  const sessions = threads.filter(thread => 'project-' + thread.cwd === menu.projectKey);
                  const ranks = sessionRanks(sessions, option);
                  setOrders({ ...orders, [menu.projectKey]: { option, ranks } });
                  menu.trigger.focus();
                  setMenu(null);
                }}>{option}</button>
            );
          }) : <>
            <button type="button" role="menuitem" className="nav-menu-item" onClick={() => startRename(menu.id)}>Rename</button>
            <button type="button" role="menuitem" className="nav-menu-item nav-menu-delete" onClick={() => deleteSession(menu.id)}>Delete session</button>
          </>}
        </div>,
        document.body
      )}
    </MotionConfig>
  );
}
