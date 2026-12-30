import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight01Icon, CheckListIcon, CodeIcon, InboxIcon, Megaphone01Icon,
  PaintBoardIcon, Search01Icon, SidebarLeftIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Remold, useConnectorMotion } from '@remold-ui/react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import './sidebar.css';

const links = [['Search', Search01Icon], ['Inbox', InboxIcon], ['My tasks', CheckListIcon]];
const teams = [
  { name: 'Design', icon: PaintBoardIcon, pages: ['Briefs', 'Reviews', 'Assets'] },
  { name: 'Engineering', icon: CodeIcon, pages: ['Issues', 'Pull requests', 'Releases'] },
  { name: 'Marketing', icon: Megaphone01Icon, pages: ['Campaigns', 'Launch plan'] },
];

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

function TeamTree({ team, active, select, trigger, expanded = true }) {
  const root = useRef(null);
  const tracking = useConnectorMotion(root);
  const flyout = !trigger;
  const anchor = flyout ? 'menu-' + team.name : team.name;

  return (
    <Remold.Connectors ref={root} className="nav-tree" radius={9} gap={3}>
      {trigger ?? (
        <div className="nav-row">
          <Icon icon={team.icon} anchor={anchor} />
          {team.name}
        </div>
      )}
      {expanded && team.pages.map((page, index) => (
        <motion.button
          key={page}
          type="button"
          className="nav-row nav-page"
          {...tracking}
          initial={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { delay: index * 0.035 } }}
          data-rm-link={anchor}
          data-rm-line={active === page ? 'lit' : undefined}
          aria-current={active === page ? 'page' : undefined}
          onClick={() => select(page)}
        >
          {active === page && (flyout ? <span className="nav-highlight" /> : <Highlight />)}
          <span>{page}</span>
        </motion.button>
      ))}
    </Remold.Connectors>
  );
}

export default function SidebarNav() {
  const [active, setActive] = useState('Reviews');
  const [open, setOpen] = useState(['Design', 'Engineering']);
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const [flyout, setFlyout] = useState(null);
  const timer = useRef();
  const trigger = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function show(team, button) {
    clearTimeout(timer.current);
    trigger.current = button;
    const top = button.getBoundingClientRect().top - 6;
    setFlyout({ team, top: Math.max(8, Math.min(top, window.innerHeight - 160)) });
  }

  function dismiss() {
    clearTimeout(timer.current);
    trigger.current?.focus({ preventScroll: true });
    setFlyout(null);
  }

  function select(page) {
    setActive(page);
    if (flyout) dismiss();
    if (window.matchMedia('(max-width: 800px)').matches) setCollapsed(true);
  }

  function toggle(name) {
    setOpen((names) => names.includes(name) ? names.filter((item) => item !== name) : [...names, name]);
  }

  return (
    <MotionConfig transition={{ type: 'spring', duration: 0.45, bounce: 0.2 }} reducedMotion="user">
      <motion.nav
        className="sidebar"
        aria-label="Workspace"
        data-collapsed={collapsed}
        initial={false}
        animate={{ width: collapsed ? 56 : 272 }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          if (flyout) dismiss();
          else if (window.matchMedia('(max-width: 800px)').matches) setCollapsed(true);
        }}
      >
        <div className="nav-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-name">website-cli</span>
          </div>
          <button
            className="nav-row"
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            onClick={() => {
              setFlyout(null);
              setCollapsed(!collapsed);
            }}
          >
            <Icon icon={SidebarLeftIcon} />
          </button>
        </div>
        {links.map(([name, icon]) => (
          <button
            key={name}
            className="nav-row"
            type="button"
            aria-label={name}
            title={collapsed ? name : undefined}
            aria-current={active === name ? 'page' : undefined}
            onClick={() => select(name)}
          >
            {active === name && <Highlight />}
            <Icon icon={icon} />
            <span className="nav-label">{name}</span>
            {name === 'Inbox' && <span className="nav-count">4</span>}
          </button>
        ))}
        <div className="nav-heading"><span className="nav-label">Teams</span></div>
        {teams.map((team) => {
          const expanded = !collapsed && open.includes(team.name);
          const current = team.pages.includes(active);
          const flying = flyout?.team === team;
          const reveal = (event) => show(team, event.currentTarget);
          return (
            <motion.div
              layout="position"
              key={team.name}
              className="nav-team"
              onBlur={(event) => {
                if (flying && !event.currentTarget.contains(event.relatedTarget)) setFlyout(null);
              }}
              onPointerEnter={() => clearTimeout(timer.current)}
              onPointerLeave={() => {
                if (flying) timer.current = setTimeout(() => setFlyout(null), 140);
              }}
            >
              <TeamTree
                team={team}
                active={active}
                select={select}
                expanded={expanded}
                trigger={
                  <button
                    type="button"
                    className="nav-row"
                    aria-label={team.name}
                    aria-expanded={expanded || flying}
                    onPointerEnter={collapsed ? reveal : undefined}
                    onFocus={collapsed ? reveal : undefined}
                    onClick={collapsed ? reveal : () => toggle(team.name)}
                  >
                    {current && !expanded && <Highlight />}
                    {collapsed && !flying && <motion.span layoutId={team.name} className="nav-tile" />}
                    <Icon icon={team.icon} anchor={team.name} />
                    <span className="nav-label">{team.name}</span>
                    {!collapsed && <HugeiconsIcon icon={ArrowRight01Icon} className="nav-arrow" size={14} aria-hidden="true" />}
                  </button>
                }
              />
              <AnimatePresence>
                {flying && (
                  <motion.div
                    role="group"
                    aria-label={team.name}
                    layoutId={team.name}
                    className="nav-flyout"
                    style={{ top: flyout.top, borderRadius: 16 }}
                    exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    onPointerEnter={() => clearTimeout(timer.current)}
                  >
                    <TeamTree team={team} active={active} select={select} />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </motion.nav>
    </MotionConfig>
  );
}
