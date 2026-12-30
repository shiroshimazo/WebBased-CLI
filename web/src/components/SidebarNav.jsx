import { useEffect, useRef, useState } from 'react';
import {
  Analytics03Icon, ArrowRight01Icon, Folder02Icon, Layers01Icon, PlusIcon, Search01Icon, Settings02Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Remold, useConnectorMotion } from '@remold-ui/react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import './sidebar.css';

const projectName = 'inventory-system';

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

function ProjectTree({ threads, active, select, trigger, expanded = true }) {
  const root = useRef(null);
  const tracking = useConnectorMotion(root);
  const flyout = !trigger;
  const anchor = flyout ? 'menu-' + projectName : projectName;

  return (
    <Remold.Connectors ref={root} className="nav-tree" radius={9} gap={3}>
      {trigger ?? (
        <div className="nav-row">
          <Icon icon={Folder02Icon} anchor={anchor} />
          {projectName}
        </div>
      )}
      {expanded && threads.map(({ name: thread, status }, index) => (
        <motion.button
          key={thread}
          type="button"
          className="nav-row nav-page"
          {...tracking}
          initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { delay: index * 0.035 } }}
          data-rm-link={anchor}
          data-rm-line={active === thread ? 'lit' : undefined}
          aria-current={active === thread ? 'page' : undefined}
          onClick={() => select(thread)}
        >
          {active === thread && (flyout ? <span className="nav-highlight" /> : <Highlight />)}
          <span className="nav-label">{thread}</span>
          <span className="nav-status" data-status={status}>{status}</span>
        </motion.button>
      ))}
    </Remold.Connectors>
  );
}

export default function SidebarNav({
  collapsed, onCollapse, threads, active, onSelect, onNewSession, themeLabel, onToggleTheme,
}) {
  const [open, setOpen] = useState(true);
  const [panel, setPanel] = useState('');
  const [query, setQuery] = useState('');
  const dialog = useRef(null);
  const [flyout, setFlyout] = useState(null);
  const timer = useRef();
  const trigger = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (panel) dialog.current.showModal();
  }, [panel]);

  if (!collapsed && flyout) setFlyout(null);

  function show(button) {
    clearTimeout(timer.current);
    trigger.current = button;
    const top = button.getBoundingClientRect().top - 6;
    setFlyout({ top: Math.max(8, Math.min(top, window.innerHeight - 160)) });
  }

  function dismiss() {
    clearTimeout(timer.current);
    trigger.current?.focus({ preventScroll: true });
    setFlyout(null);
  }

  function select(thread) {
    if (thread) onSelect(thread);
    else onNewSession();
    setOpen(true);
    dialog.current.close();
    if (flyout) dismiss();
    if (window.matchMedia('(max-width: 800px)').matches) onCollapse();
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

  const expanded = !collapsed && open;
  const reveal = (event) => show(event.currentTarget);
  const matches = threads.filter(({ name: thread }) =>
    (projectName + ' ' + thread).toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <MotionConfig transition={{ type: 'spring', duration: 0.45, bounce: 0.2 }} reducedMotion="user">
      <motion.nav
        id="workspace-nav"
        className="sidebar"
        aria-label="Workspace"
        data-collapsed={collapsed}
        initial={false}
        animate={{ width: collapsed ? 56 : 272 }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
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
        <h2 className="nav-heading"><span>Projects</span></h2>
        <motion.div
          layout="position"
          className="nav-project"
          onBlur={(event) => {
            if (flyout && !event.currentTarget.contains(event.relatedTarget)) setFlyout(null);
          }}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={() => {
            if (flyout) timer.current = setTimeout(() => setFlyout(null), 140);
          }}
        >
          <ProjectTree
            threads={threads}
            active={active}
            select={select}
            expanded={expanded}
            trigger={
              <button
                type="button"
                className="nav-row"
                aria-label={projectName}
                aria-expanded={expanded || Boolean(flyout)}
                onPointerEnter={collapsed ? reveal : undefined}
                onFocus={collapsed ? reveal : undefined}
                onClick={collapsed ? reveal : () => setOpen(!open)}
              >
                {!expanded && <Highlight />}
                {collapsed && !flyout && <motion.span layoutId={projectName} className="nav-tile" />}
                <Icon icon={Folder02Icon} anchor={projectName} />
                <span className="nav-label">{projectName}</span>
                {!collapsed && <HugeiconsIcon icon={ArrowRight01Icon} className="nav-arrow" size={14} aria-hidden="true" />}
              </button>
            }
          />
          <AnimatePresence>
            {flyout && (
              <motion.div
                role="group"
                aria-label={projectName}
                layoutId={projectName}
                className="nav-flyout"
                style={{ top: flyout.top, borderRadius: 16 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                onPointerEnter={() => clearTimeout(timer.current)}
              >
                <ProjectTree threads={threads} active={active} select={select} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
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
              {matches.length ? <h3>{projectName}</h3> : <p>No matching projects or threads.</p>}
              {matches.map(({ name: thread }) => (
                <button className="nav-row" key={thread} type="button" onClick={() => select(thread)}>{thread}</button>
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
    </MotionConfig>
  );
}
