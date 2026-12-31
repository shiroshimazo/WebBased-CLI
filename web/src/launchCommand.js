export function launchCommand(cli, model, effort, session) {
  if (!['codex', 'claude', 'opencode'].includes(cli)) throw new Error('Unknown CLI');
  if (!model && !effort) return cli;
  if (cli === 'opencode') {
    if (!/^ses_[\w-]+$/.test(session)) throw new Error('Invalid OpenCode session');
    return 'opencode --session ' + session;
  }
  if (!/^[a-zA-Z0-9][\w.:/+[\]-]*$/.test(model) || !/^[\w-]*$/.test(effort)) {
    throw new Error('Invalid model or effort');
  }
  let command = cli;
  if (cli !== 'claude' || model !== 'default') command += ' --model "' + model + '"';
  if (!effort) return command;
  return command + (cli === 'codex' ? ' -c model_reasoning_effort="' + effort + '"' : ' --effort ' + effort);
}
