export const slashCommands = {
  codex: `model permissions plan review status diff compact resume new init help
    fast approve raw agents subagents ide config keymap vim setup-default-sandbox apps plugins hooks
    clear rename archive delete copy exit quit experimental memories skills import logout mention
    presets daybreak voice ps stop fork app side btw usage debug-config statusline title theme pets pet
    tui export recap cd pwd cwd worktree daemon warnings clean cloud cloud-environment ide-context
    local project reasoning feedback goal mcp approvals agent sandbox persistent rc remote dot debug rollout`.split(/\s+/),
  claude: `help model plan clear compact context cost resume review status
    access add-dir advisor agents artifact-capabilities artifact-diagramming artifacts auto-mode-setup
    autocompact autofix-pr background batch big-bets branch btw buddy bug cd changelog chrome claude-api
    claude-approvals claude-in-chrome code-review color config copy dataviz debug deep-research design
    design-sync desktop diff doctor effort eval-builder exit export fast feedback fewer-permission-prompts
    focus fork goal heapdump hooks ide import init insights install-github-app install-slack-app keybindings
    list-agents login logout loop mcp memory mobile motion notifications output-style passes permissions
    plugin plugin-authoring powerup pr-comments privacy-settings project radio rate-limit-options
    recap reload-plugins reload-skills remote-control remote-env rename restart rewind run
    run-skill-generator sandbox schedule scroll-speed security-review setup-bedrock setup-vertex ship
    simplify skill-doctor skills slides stats statusline steward stickers stop subtask tags tasks
    team-onboarding teleport terminal-setup theme tui ultraplan ultrareview update-config upgrade usage
    usage-credits verify vim voice web-setup whiteboard workflow-authoring workflows`.split(/\s+/),
  opencode: `models agents sessions new undo redo editor help compact connect details exit export
    init mcp share themes thinking unshare timeline fork copy status skills commands highlights btw side
    clear reset continue resume summarize quit q`.split(/\s+/),
};

export function matchCommands(commands, text) {
  if (!commands || !/^\/[\w-]*$/.test(text)) return [];
  const prefix = text.slice(1).toLowerCase();
  return commands.filter(command => command.startsWith(prefix));
}
