export interface HookDefinition {
	name: string;
	matcher?: string;
}

export interface HookSet {
	definitions: readonly HookDefinition[];
	argument: string;
	denyRule: string | null;
	owns(value: unknown): boolean;
}

export const HOOKS_VERSION: number = 1;

const PROJECT_ARGUMENT: string = '${CLAUDE_PROJECT_DIR}/agent-vision/collector.mjs';

export const PROJECT_HOOKS: HookSet = {
	definitions: [
		{ name: 'SessionStart' },
		{ name: 'UserPromptSubmit' },
		{ name: 'SubagentStart' },
		{ name: 'SubagentStop' },
		{ name: 'Stop' },
		{ name: 'SessionEnd' },
		{ name: 'PreToolUse', matcher: 'Agent|AskUserQuestion' },
		{ name: 'PostToolUse', matcher: 'Agent' },
		{ name: 'PermissionRequest' },
		{ name: 'PostToolBatch' },
		{ name: 'Interrupt' },
		{ name: 'StopFailure' },
	],
	argument: PROJECT_ARGUMENT,
	denyRule: 'Edit(/agent-vision/**)',
	owns: (value: unknown): boolean => value === PROJECT_ARGUMENT,
};

export function isManagedEvent(set: HookSet, event: string): boolean {
	return set.definitions.some((definition: HookDefinition) => definition.name === event);
}

export interface HookGroup {
	matcher?: string;
	hooks: { type: 'command'; command: string; args: string[]; timeout: number }[];
}

export function hookGroup(set: HookSet, { name, matcher }: HookDefinition): HookGroup {
	return {
		...(matcher === undefined ? {} : { matcher }),
		hooks: [{ type: 'command', command: 'node', args: [set.argument, name], timeout: 5 }],
	};
}

export function isOwnHandler(set: HookSet, handler: Record<string, unknown>): boolean {
	const args: unknown = handler['args'];
	return (
		set.owns(handler['command']) ||
		(Array.isArray(args) && args.some((value: unknown) => set.owns(value)))
	);
}

export function isCurrentHandler(
	set: HookSet,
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
		JSON.stringify(handler['args']) === JSON.stringify([set.argument, definition.name])
	);
}
