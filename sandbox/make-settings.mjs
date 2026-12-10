// Writes .claude/settings.json for the spike.
import { writeFileSync } from 'node:fs';

const shell = (hook, form = 'shell', extra = {}) => ({
	type: 'command',
	command: `node "$CLAUDE_PROJECT_DIR/record-hook.mjs" ${hook} ${form}`,
	timeout: 5,
	...extra,
});
const exec = (hook) => ({
	type: 'command',
	command: 'node',
	args: ['${CLAUDE_PROJECT_DIR}/record-hook.mjs', hook, 'exec'],
	timeout: 5,
});

const hooks = {};
for (const hook of [
	'SessionStart',
	'UserPromptSubmit',
	'PreToolUse',
	'PostToolUse',
	'SubagentStart',
	'SubagentStop',
	'Stop',
	'SessionEnd',
	'Notification',
]) {
	hooks[hook] = [{ hooks: [shell(hook)] }];
}
// P-06: compare command forms on SessionStart.
hooks.SessionStart[0].hooks.push(
	exec('SessionStart'),
	shell('SessionStart', 'powershell', { shell: 'powershell' }),
);

writeFileSync(
	new URL('./.claude/settings.json', import.meta.url),
	JSON.stringify({ agent: 'orchestrator-agent', hooks }, null, '	') + '\n',
);
