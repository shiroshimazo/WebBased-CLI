import { memo, useEffect, useId, useState } from 'react';
import { getModels, startOpenCode } from '../api';
import { launchCommand } from '../launchCommand';
import { usePopover } from './designme/lib/popover';
import { Icon } from './designme/lib/icons';

const names = { codex: 'Codex', claude: 'Claude', opencode: 'OpenCode' };

function Choice({ group, value, selected, onSelect, children }) {
  return (
    <label className="picker-choice">
      <input type="radio" name={group} value={value} checked={value === selected} onChange={() => onSelect(value)} />
      <span>{children}</span>
    </label>
  );
}

function LocalModelPicker({ clis, token, cwd, onLaunch }) {
  const group = useId();
  const menu = usePopover({ align: 'end' });
  const [cli, setCli] = useState(clis[0]);
  const [catalog, setCatalog] = useState({});
  const [selection, setSelection] = useState(null);
  const [effort, setEffort] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const models = catalog[cli];
  const model = selection ?? models?.[0]?.id ?? '';
  const picked = models?.find(item => item.id === model);
  const filtered = models?.filter(item => (item.name + ' ' + item.id).toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!menu.open || !cli) return;
    let current = true;
    setError('');
    setQuery('');
    getModels(token, cli).then(({ models }) => {
      if (current) setCatalog(previous => ({ ...previous, [cli]: models }));
    }).catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [menu.open, cli, token]);

  function chooseModel(id) {
    setSelection(id);
    setEffort('');
  }

  async function launch() {
    setBusy(true);
    try {
      const session = cli === 'opencode' && model ? await startOpenCode(token, model, effort, cwd) : null;
      const command = launchCommand(cli, model, effort, session?.id);
      menu.close();
      onLaunch(command, cwd);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const label = picked?.name ?? names[cli] ?? 'Model';
  return (
    <>
      <button {...menu.trigger} type="button" className="dm-chip model-trigger" aria-haspopup="dialog"
        aria-label={'Model picker, ' + label}>
        <Icon name="cpu" />
        <span>{label}</span>
        <Icon name="chev-d" size="xs" />
      </button>
      <div {...menu.pop} className={menu.pop.className + ' local-picker'} role="dialog" aria-label="Model picker">
        {!cli ? <p role="status">No local CLI found. Add Codex, Claude or OpenCode to PATH.</p> : (
          <>
            <div className="picker-columns" inert={busy}>
              <div role="radiogroup" aria-label="Local CLI">
                {clis.map(id => <Choice key={id} group={group + 'cli'} value={id} selected={cli}
                  onSelect={id => { setCli(id); chooseModel(null); }}>{names[id]}</Choice>)}
              </div>
              <div className="picker-models">
                {models?.length > 12 && <input type="search" aria-label="Search models" placeholder="Search models"
                  value={query} onChange={event => setQuery(event.target.value)} />}
                <div role="radiogroup" aria-label="Model">
                  {!query && !models?.some(item => item.id === 'default') &&
                    <Choice group={group + 'model'} value="" selected={model} onSelect={chooseModel}>CLI default</Choice>}
                  {!models && !error && <div role="status">Loading models...</div>}
                  {models && !filtered.length && <div role="status">{query ? 'No matches' : 'No models reported'}</div>}
                  {filtered?.map(item => (
                    <Choice key={item.id} group={group + 'model'} value={item.id} selected={model} onSelect={chooseModel}>
                      {item.id === 'default' ? 'Default' : item.name}
                      {cli === 'opencode' && <small>{item.id}</small>}
                    </Choice>
                  ))}
                </div>
              </div>
            </div>
            <div className="picker-efforts" role="radiogroup" aria-label="Reasoning effort" inert={busy}>
              <div className="dm-muted">Reasoning effort</div>
              {['', ...(picked?.efforts ?? [])].map(level => (
                <Choice key={level} group={group + 'effort'} value={level} selected={effort} onSelect={setEffort}>
                  {level === 'xhigh' ? 'Extra high' : level || 'Default'}
                </Choice>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <button type="button" className="btn btn-secondary" disabled={busy || (model && !picked) || (effort && !picked?.efforts.includes(effort))} onClick={launch}>
              {busy ? 'Opening...' : 'Open ' + names[cli] + ' in new terminal'}
            </button>
          </>
        )}
      </div>
    </>
  );
}

export default memo(LocalModelPicker);
