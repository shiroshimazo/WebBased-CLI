import { useEffect, useImperativeHandle, useReducer, useRef } from 'react';
import {
  Cancel01Icon, ComputerTerminal01Icon, DiffIcon, Folder01Icon, Globe02Icon, PlusIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { usePopover } from './designme/lib/popover';
import TerminalView from './TerminalView.jsx';

const actions = [
  ['Review', DiffIcon],
  ['Browser', Globe02Icon],
  ['Terminal', ComputerTerminal01Icon],
  ['Open file', Folder01Icon],
];

export function terminalTabs(state, { type, id, status }) {
  const { tabs, active, next } = state;
  switch (type) {
    case 'open':
      return { tabs: [...tabs, { id: next, status: 'Starting' }], active: next, next: next + 1 };
    case 'select':
      return { ...state, active: id };
    case 'close': {
      const index = tabs.findIndex(tab => tab.id === id);
      const remaining = tabs.filter(tab => tab.id !== id);
      const neighbor = remaining[index] ?? remaining.at(-1);
      return { ...state, tabs: remaining, active: active === id ? neighbor?.id : active };
    }
    case 'status':
      return { ...state, tabs: tabs.map(tab => tab.id === id ? { id, status } : tab) };
    default:
      return state;
  }
}

export default function ProjectPanel({ ref, cwd, token, selected, open }) {
  const [{ tabs, active }, dispatch] = useReducer(terminalTabs, { tabs: [], next: 1 });
  const menu = usePopover({ align: 'end', side: 'down' });
  const current = useRef(null);
  const visible = selected && open;

  function openTerminal() {
    menu.close();
    dispatch({ type: 'open' });
  }
  useImperativeHandle(ref, () => ({ openTerminal }));
  useEffect(() => {
    if (visible) current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    else menu.close();
  }, [active, visible]);

  function choices(popup) {
    return actions.map(([label, icon]) => (
      <button key={label} type="button" className={popup ? 'nav-menu-item' : 'btn btn-secondary'}
        role={popup ? 'menuitem' : undefined} disabled={label !== 'Terminal'}
        onClick={label === 'Terminal' ? openTerminal : undefined}>
        <HugeiconsIcon icon={icon} size={popup ? 15 : 18} aria-hidden="true" />
        {label}
        {label === 'Terminal' && <kbd>Ctrl Alt T</kbd>}
      </button>
    ));
  }

  return (
    <div className="project-panel" hidden={!selected}>
      <div className="terminal-toolbar">
        <div className="terminal-tabs" role="group" aria-label="Terminal tabs">
          {tabs.map(({ id, status }) => (
            <div key={id} ref={id === active ? current : null} className="terminal-tab" data-active={id === active}>
              <button type="button" aria-pressed={id === active} title={cwd + ' · ' + status}
                onClick={() => dispatch({ type: 'select', id })}>
                <HugeiconsIcon icon={ComputerTerminal01Icon} size={15} aria-hidden="true" />
                Terminal {id}
              </button>
              <button type="button" aria-label={'Close terminal ' + id}
                onClick={() => dispatch({ type: 'close', id })}>
                <HugeiconsIcon icon={Cancel01Icon} size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <button type="button" {...menu.trigger} aria-label="Add tab" title="Add tab">
          <HugeiconsIcon icon={PlusIcon} size={16} aria-hidden="true" />
        </button>
        <div {...menu.pop} style={{ ...menu.pop.style, left: undefined }}
          className={menu.pop.className + ' terminal-menu'} role="menu" aria-label="Add tab">
          {choices(true)}
        </div>
      </div>
      {!tabs.length && <div className="panel-actions">{choices(false)}</div>}
      {tabs.map(({ id }) => (
        <TerminalView key={id} cwd={cwd} token={token} active={visible && id === active}
          onStatus={status => dispatch({ type: 'status', id, status })} />
      ))}
    </div>
  );
}
