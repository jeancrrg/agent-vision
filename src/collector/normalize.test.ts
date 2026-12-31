import { describe, expect, it } from 'vitest';
import { eventSchema } from '../contract';
import { normalize, type Draft, type HookName, type Stamp } from './normalize';

type Payload = Record<string, unknown>;

const STAMP: Stamp = { id: '01ARZ3NDEKTSV4RRFFQ69G0001', time: '2026-01-01T10:00:00.000Z' };

function eventOf(hook: HookName, payload: Payload = {}): Payload | null {
	const draft: Draft | null = normalize(hook, { session_id: 's1', ...payload }, STAMP);
	return draft === null ? null : (JSON.parse(JSON.stringify(draft.event)) as Payload);
}

describe('normalize waiting events', () => {
	it.each<[string, HookName, Payload, string, string | null]>([
		['a permission request', 'PermissionRequest', { tool_name: 'Bash' }, 'permission', null],
		[
			'a permission request of a subagent',
			'PermissionRequest',
			{ tool_name: 'Bash', agent_id: 'a1' },
			'permission',
			'a1',
		],
		['a plan approval', 'PermissionRequest', { tool_name: 'ExitPlanMode' }, 'plan', null],
		['a question', 'PreToolUse', { tool_name: 'AskUserQuestion' }, 'question', null],
	])(
		'should write wait_start for %s',
		(_: string, hook: HookName, payload: Payload, kind: string, agentId: string | null) => {
			expect(eventOf(hook, payload)).toMatchObject({ event: 'wait_start', kind, agentId });
		},
	);

	it.each<[HookName, Payload]>([
		['PermissionRequest', { tool_name: 'AskUserQuestion' }],
		['PreToolUse', { tool_name: 'Bash' }],
		['PostToolUse', { tool_name: 'AskUserQuestion' }],
	])('should write nothing for %s with %j', (hook: HookName, payload: Payload) => {
		expect(eventOf(hook, payload)).toBeNull();
	});

	it.each<[Payload, string | null]>([
		[{}, null],
		[{ agent_id: 'a1' }, 'a1'],
	])('should write tool_batch for %j', (payload: Payload, agentId: string | null) => {
		expect(eventOf('PostToolBatch', payload)).toMatchObject({ event: 'tool_batch', agentId });
	});

	it.each<[Payload, string, string]>([
		[{ source: 'user', reason: 'stop' }, 'user', 'stop'],
		[{ source: 'system', reason: 'permission_denied' }, 'system', 'permission_denied'],
		[{ source: 'session', reason: 'rewind' }, 'session', 'rewind'],
		[{ source: 'free text', reason: 'free text' }, 'other', 'other'],
		[{}, 'other', 'other'],
	])('should write interrupt for %j', (payload: Payload, origin: string, reason: string) => {
		expect(eventOf('Interrupt', payload)).toMatchObject({
			event: 'interrupt',
			origin,
			reason,
		});
	});

	it.each<[unknown, string]>([
		['rate_limit', 'rate_limit'],
		['server_error', 'server_error'],
		['free text', 'unknown'],
		[undefined, 'unknown'],
	])('should write turn_failed for the error %j', (error: unknown, expected: string) => {
		expect(eventOf('StopFailure', { error })).toMatchObject({
			event: 'turn_failed',
			error: expected,
		});
	});
});

describe('normalize turn and session fields', () => {
	const task = (type: string, status: string): Payload => ({ type, status });

	it.each<[string, unknown, number | undefined]>([
		['there is no task list', undefined, undefined],
		['the list is empty', [], 0],
		[
			'there are running and other tasks',
			[
				task('subagent', 'running'),
				task('subagent', 'completed'),
				task('shell', 'running'),
				task('subagent', 'running'),
			],
			2,
		],
		[
			'there are more than 1000 running agents',
			Array.from({ length: 1001 }, (): Payload => task('subagent', 'running')),
			1000,
		],
	])(
		'should count the running agents when %s',
		(_: string, tasks: unknown, running: number | undefined) => {
			expect(eventOf('Stop', { background_tasks: tasks })?.['runningAgents']).toBe(running);
		},
	);

	it('should keep the agent type of the session start', () => {
		expect(
			eventOf('SessionStart', { source: 'startup', agent_type: 'tech-lead' }),
		).toMatchObject({ event: 'session_start', agentType: 'tech-lead' });
	});

	it.each<[HookName, Payload]>([
		['PermissionRequest', { tool_name: 'Bash' }],
		['PostToolBatch', {}],
		['Interrupt', { source: 'user', reason: 'stop' }],
		['StopFailure', { error: 'server_error' }],
		['SessionStart', { source: 'startup', agent_type: 'tech-lead' }],
	])('should write a contract event for %s', (hook: HookName, payload: Payload) => {
		const event: Payload = eventOf(hook, payload)!;

		expect(eventSchema.parse(event)).toEqual(event);
	});
});
