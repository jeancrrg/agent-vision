import { describe, expect, it } from 'vitest';
import type { AgentVisionEvent } from '../contract/event';
import { sessionWaits, type ApprovalWait, type SessionWaits } from './session-waits';

type Detail<Event> = Event extends AgentVisionEvent
	? Omit<Event, 'v' | 'id' | 'time' | 'source' | 'collector' | 'session'>
	: never;

const ORIGIN: number = Date.parse('2026-01-01T10:00:00.000Z');
const MINUTE: number = 60 * 1000;
const HOUR: number = 60 * MINUTE;

function iso(minute: number): string {
	return new Date(ORIGIN + minute * MINUTE).toISOString();
}

function event(minute: number, detail: Detail<AgentVisionEvent>): AgentVisionEvent {
	return {
		v: 1,
		id: `e-${minute}-${detail.event}`,
		time: iso(minute),
		source: 'claude-code',
		collector: '1.1.0',
		session: 'session-1',
		...detail,
	};
}

function waitStart(minute: number, agentId: string | null = null): AgentVisionEvent {
	return event(minute, { event: 'wait_start', kind: 'permission', agentId });
}

function agentStart(minute: number, agentId: string = 'a1'): AgentVisionEvent {
	return event(minute, { event: 'agent_start', agentId, agentType: 'backend' });
}

function turnStop(minute: number, runningAgents?: number): AgentVisionEvent {
	return event(minute, { event: 'turn_stop', tokens: null, runningAgents });
}

function waitsOf(events: AgentVisionEvent[], minute: number = 10): SessionWaits | undefined {
	return sessionWaits(events, new Date(ORIGIN + minute * MINUTE));
}

describe('sessionWaits', () => {
	it('should be undefined when nothing is waiting', () => {
		expect(waitsOf([])).toBeUndefined();
	});

	it.each<['permission' | 'question' | 'plan']>([['permission'], ['question'], ['plan']])(
		'should open an approval wait of kind %s',
		(kind: 'permission' | 'question' | 'plan') => {
			const events: AgentVisionEvent[] = [
				event(1, { event: 'wait_start', kind, agentId: 'a1' }),
			];

			expect(waitsOf(events)).toEqual({
				approvals: [{ kind, agentId: 'a1', since: iso(1) }],
				yourTurnSince: undefined,
			});
		},
	);

	it.each<[string, AgentVisionEvent]>([
		['its tool batch ends', event(2, { event: 'tool_batch', agentId: 'a1' })],
		['its agent stops', event(2, { event: 'agent_stop', agentId: 'a1', tokens: null })],
		['the turn stops with no agent running', turnStop(2, 0)],
		['a session starts', event(2, { event: 'session_start', reason: 'resume' })],
		['the session ends', event(2, { event: 'session_end', reason: 'other' })],
	])('should close the approval of a subagent when %s', (_: string, end: AgentVisionEvent) => {
		expect(waitsOf([waitStart(1, 'a1'), end])?.approvals ?? []).toEqual([]);
	});

	it.each<[string, AgentVisionEvent]>([
		['a request arrives', event(2, { event: 'request', auto: false })],
		[
			'the turn is interrupted',
			event(2, { event: 'interrupt', origin: 'system', reason: 'other' }),
		],
		['the turn fails', event(2, { event: 'turn_failed', error: 'server_error' })],
		['the turn stops', turnStop(2, 1)],
	])(
		'should close only the orchestrator approval when %s',
		(_: string, end: AgentVisionEvent) => {
			const waits: SessionWaits | undefined = waitsOf([
				waitStart(0),
				waitStart(1, 'a1'),
				end,
			]);

			expect(waits?.approvals.map(({ agentId }: ApprovalWait) => agentId)).toEqual(['a1']);
		},
	);

	it('should keep the other approval when the tool batch of one agent ends', () => {
		const waits: SessionWaits | undefined = waitsOf([
			waitStart(1),
			waitStart(2, 'a1'),
			event(3, { event: 'tool_batch', agentId: null }),
		]);

		expect(waits?.approvals.map(({ agentId }: ApprovalWait) => agentId)).toEqual(['a1']);
	});

	it.each<[string, AgentVisionEvent[]]>([
		['the turn stops and reports no running agent', [turnStop(3, 0)]],
		['the turn stops with no agent started', [turnStop(3)]],
		[
			'every started agent has stopped before the turn stops',
			[
				agentStart(1),
				event(2, { event: 'agent_stop', agentId: 'a1', tokens: null }),
				turnStop(3),
			],
		],
		['the user interrupts', [event(3, { event: 'interrupt', origin: 'user', reason: 'stop' })]],
		['the turn fails', [event(3, { event: 'turn_failed', error: 'rate_limit' })]],
	])('should be the turn of the user when %s', (_: string, events: AgentVisionEvent[]) => {
		expect(waitsOf(events)).toEqual({ approvals: [], yourTurnSince: iso(3) });
	});

	it.each<[string, AgentVisionEvent[]]>([
		['the turn stops and reports a running agent', [turnStop(3, 1)]],
		['the turn stops while a started agent has not stopped', [agentStart(1), turnStop(3)]],
		[
			'the interrupt does not come from the user',
			[event(3, { event: 'interrupt', origin: 'session', reason: 'other' })],
		],
		['a new request follows', [turnStop(2, 0), event(3, { event: 'request', auto: false })]],
		['the session ends', [turnStop(2, 0), event(3, { event: 'session_end', reason: 'other' })]],
	])('should not be the turn of the user when %s', (_: string, events: AgentVisionEvent[]) => {
		expect(waitsOf(events)).toBeUndefined();
	});

	it.each<[string, AgentVisionEvent]>([
		['an approval', waitStart(0)],
		['the turn of the user', turnStop(0, 0)],
	])('should drop %s after 12 hours', (_: string, start: AgentVisionEvent) => {
		const justBefore: Date = new Date(ORIGIN + 12 * HOUR - 1);
		const limit: Date = new Date(ORIGIN + 12 * HOUR);

		expect(sessionWaits([start], justBefore)).toBeDefined();
		expect(sessionWaits([start], limit)).toBeUndefined();
	});
});
