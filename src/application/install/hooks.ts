const OWN_MARKER: string = '.claude/agent-vision/collector.mjs';
const COLLECTOR_ARGUMENT: string = '${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs';

export interface HookDefinition {
	name: string;
	matcher?: string;
}

export const HOOKS: readonly HookDefinition[] = [
	{ name: 'SessionStart' },
	{ name: 'UserPromptSubmit' },
	{ name: 'PreToolUse', matcher: 'Agent' },
	{ name: 'PostToolUse', matcher: 'Agent' },
	{ name: 'SubagentStart' },
	{ name: 'SubagentStop' },
	{ name: 'Stop' },
	{ name: 'SessionEnd' },
];

export function isManagedEvent(event: string): boolean {
	return HOOKS.some((definition: HookDefinition) => definition.name === event);
}

export interface HookGroup {
	matcher?: string;
	hooks: { type: 'command'; command: string; args: string[]; timeout: number }[];
}

export function hookGroup({ name, matcher }: HookDefinition): HookGroup {
	return {
		...(matcher === undefined ? {} : { matcher }),
		hooks: [{ type: 'command', command: 'node', args: [COLLECTOR_ARGUMENT, name], timeout: 5 }],
	};
}

function mentionsCollector(value: unknown): boolean {
	return typeof value === 'string' && value.includes(OWN_MARKER);
}

export function isOwnHandler(handler: Record<string, unknown>): boolean {
	const args: unknown = handler['args'];
	return (
		mentionsCollector(handler['command']) ||
		(Array.isArray(args) && args.some(mentionsCollector))
	);
}

export function isCurrentHandler(
	handler: Record<string, unknown>,
	matcher: unknown,
	definition: HookDefinition,
): boolean {
	const matches: boolean =
		definition.matcher === undefined
			? matcher === undefined || matcher === '' || matcher === '*'
			: matcher === definition.matcher;
	return (
		matches &&
		handler['type'] === 'command' &&
		handler['command'] === 'node' &&
		JSON.stringify(handler['args']) === JSON.stringify([COLLECTOR_ARGUMENT, definition.name])
	);
}
