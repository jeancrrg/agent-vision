import { describe, expect, it } from 'vitest';
import {
	hookGroup,
	isCurrentHandler,
	isOwnHandler,
	PROJECT_HOOKS,
	type HookDefinition,
} from './hooks';

const ARGUMENT: string = '${CLAUDE_PROJECT_DIR}/agent-vision/collector.mjs';

const stop: HookDefinition = { name: 'Stop' };
const tool: HookDefinition = { name: 'PostToolUse', matcher: 'Agent' };

function handlerFor(name: string): Record<string, unknown> {
	return { type: 'command', command: 'node', args: [ARGUMENT, name] };
}

describe('project hooks', () => {
	it('should run the collector with node and a five second timeout', () => {
		expect(hookGroup(PROJECT_HOOKS, tool)).toEqual({
			matcher: 'Agent',
			hooks: [
				{ type: 'command', command: 'node', args: [ARGUMENT, 'PostToolUse'], timeout: 5 },
			],
		});
	});

	it.each<[boolean, Record<string, unknown>]>([
		[true, { command: ARGUMENT }],
		[true, { command: 'node', args: [ARGUMENT] }],
		[false, { command: 'node', args: ['outro/collector.mjs'] }],
		[false, { command: `node ${ARGUMENT}` }],
	])(
		'should answer %s about owning the handler %j',
		(expected: boolean, handler: Record<string, unknown>) => {
			expect(isOwnHandler(PROJECT_HOOKS, handler)).toBe(expected);
		},
	);

	it.each<[boolean, unknown, HookDefinition]>([
		[true, undefined, stop],
		[true, '', stop],
		[true, '*', stop],
		[false, 'Agent', stop],
		[true, 'Agent', tool],
		[false, undefined, tool],
	])(
		'should answer %s about the handler being current when the matcher is %j',
		(expected: boolean, matcher: unknown, definition: HookDefinition) => {
			expect(
				isCurrentHandler(PROJECT_HOOKS, handlerFor(definition.name), matcher, definition),
			).toBe(expected);
		},
	);
});
