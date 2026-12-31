import { describe, expect, it } from 'vitest';
import type {
	AgentCallEvent,
	AgentLinkEvent,
	AgentStartEvent,
	AgentStopEvent,
	AgentVisionEvent,
	RequestEvent,
	SessionEndEvent,
	SessionStartEvent,
	Tokens,
	TurnStopEvent,
} from '../contract/event';
import { projectSession } from './project-session';
import type { AgentCall, Session, SessionLimits, SessionRequest } from './session';

interface Base {
	v: 1;
	id: string;
	time: string;
	source: string;
	collector: string;
	session: string;
}

const ORIGIN: number = Date.parse('2026-01-01T10:00:00.000Z');
const MINUTE: number = 60 * 1000;
const NONE: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

let sequence: number = 0;

function eventId(order: number): string {
	return `01ARZ3NDEKTSV4RRFFQ69G${String(order).padStart(4, '0')}`;
}

function instant(minute: number, millisecond: number = 0): Date {
	return new Date(ORIGIN + minute * MINUTE + millisecond);
}

function iso(minute: number, millisecond: number = 0): string {
	return instant(minute, millisecond).toISOString();
}

function base(minute: number): Base {
	sequence += 1;
	return {
		v: 1,
		id: eventId(sequence),
		time: iso(minute),
		source: 'claude-code',
		collector: '1.0.0',
		session: 'session-1',
	};
}

function tokens(input: number, output: number, cacheRead: number, cacheWrite: number): Tokens {
	return { input, output, cacheRead, cacheWrite };
}

function sessionStart(
	minute: number,
	overrides: Partial<SessionStartEvent> = {},
): SessionStartEvent {
	return { ...base(minute), event: 'session_start', reason: 'startup', ...overrides };
}

function sessionEnd(minute: number, overrides: Partial<SessionEndEvent> = {}): SessionEndEvent {
	return { ...base(minute), event: 'session_end', reason: 'exit', ...overrides };
}

function request(minute: number, overrides: Partial<RequestEvent> = {}): RequestEvent {
	return { ...base(minute), event: 'request', auto: false, ...overrides };
}

function agentCall(minute: number, overrides: Partial<AgentCallEvent> = {}): AgentCallEvent {
	return {
		...base(minute),
		event: 'agent_call',
		toolUseId: 'tool-1',
		agentType: 'backend',
		callerId: null,
		description: 'first task',
		...overrides,
	};
}

function agentLink(minute: number, overrides: Partial<AgentLinkEvent> = {}): AgentLinkEvent {
	return {
		...base(minute),
		event: 'agent_link',
		toolUseId: 'tool-1',
		agentId: 'agent-1',
		agentType: 'backend',
		...overrides,
	};
}

function agentStart(minute: number, overrides: Partial<AgentStartEvent> = {}): AgentStartEvent {
	return {
		...base(minute),
		event: 'agent_start',
		agentId: 'agent-1',
		agentType: 'backend',
		...overrides,
	};
}

function agentStop(minute: number, overrides: Partial<AgentStopEvent> = {}): AgentStopEvent {
	return {
		...base(minute),
		event: 'agent_stop',
		agentId: 'agent-1',
		agentType: 'backend',
		tokens: tokens(1, 2, 3, 4),
		...overrides,
	};
}

function turnStop(minute: number, overrides: Partial<TurnStopEvent> = {}): TurnStopEvent {
	return { ...base(minute), event: 'turn_stop', tokens: tokens(10, 20, 30, 40), ...overrides };
}

function project(events: readonly AgentVisionEvent[], now: Date, limits?: SessionLimits): Session {
	const session: Session | null = projectSession(events, now, limits);
	if (session === null) throw new Error('no session was projected');
	return session;
}

function callOf(session: Session, agentId: string): AgentCall {
	const found: AgentCall | undefined = session.calls.find(
		(call: AgentCall): boolean => call.id === agentId,
	);
	if (found === undefined) throw new Error(`call not found: ${agentId}`);
	return found;
}

function descriptions(session: Session): [string, string | undefined][] {
	return session.calls.map((call: AgentCall): [string, string | undefined] => [
		call.id,
		call.description,
	]);
}

describe('projectSession', () => {
	describe('session', () => {
		it('should return null when there are no events', () => {
			expect(projectSession([], instant(0))).toBeNull();
		});

		it('should rebuild the whole session from a simple delegation', () => {
			const events: AgentVisionEvent[] = [
				sessionStart(0),
				request(1, { promptId: 'prompt-1' }),
				agentCall(2, { promptId: 'prompt-1' }),
				agentStart(3),
				agentStop(4),
				turnStop(5),
				sessionEnd(6),
			];

			expect(projectSession(events, instant(7))).toEqual({
				id: 'session-1',
				startedAt: iso(0),
				lastEventAt: iso(6),
				endedAt: iso(6),
				status: 'ended',
				requests: [{ id: 'prompt-1', time: iso(1), auto: false }],
				calls: [
					{
						id: 'agent-1',
						agentType: 'backend',
						callerId: null,
						requestId: 'prompt-1',
						description: 'first task',
						startedAt: iso(3),
						endedAt: iso(4),
						status: 'done',
						tokens: tokens(1, 2, 3, 4),
					},
				],
				orchestratorTokens: tokens(10, 20, 30, 40),
				tokensTotal: tokens(11, 22, 33, 44),
			});
		});

		it('should produce the same session when events arrive out of order', () => {
			const ordered: AgentVisionEvent[] = [
				sessionStart(0),
				request(1, { promptId: 'prompt-1' }),
				agentCall(2),
				agentStart(3),
				agentStop(4),
				turnStop(5),
			];
			const shuffled: AgentVisionEvent[] = [5, 3, 0, 4, 2, 1].flatMap(
				(index: number): AgentVisionEvent[] => ordered.slice(index, index + 1),
			);

			expect(projectSession(shuffled, instant(6))).toEqual(
				projectSession(ordered, instant(6)),
			);
		});

		it('should not mutate the received events', () => {
			const events: AgentVisionEvent[] = [
				agentStop(4),
				agentStart(3),
				sessionStart(0),
				agentCall(2),
			];
			const snapshot: AgentVisionEvent[] = structuredClone(events);
			for (const event of events) Object.freeze(event);
			Object.freeze(events);

			expect((): Session | null => projectSession(events, instant(5))).not.toThrow();
			expect(events).toEqual(snapshot);
		});

		it('should keep only the first occurrence of a repeated event id', () => {
			const stop: AgentStopEvent = agentStop(3);
			const asked: RequestEvent = request(1);
			const events: AgentVisionEvent[] = [
				asked,
				agentStart(2),
				stop,
				{ ...stop, time: iso(20), tokens: tokens(100, 100, 100, 100) },
				{ ...asked },
			];

			const session: Session = project(events, instant(4));

			expect(session.requests).toHaveLength(1);
			expect(session.lastEventAt).toBe(iso(3));
			expect(callOf(session, 'agent-1').endedAt).toBe(iso(3));
			expect(session.tokensTotal).toEqual(tokens(1, 2, 3, 4));
		});

		it.each<[string, number, number, Session['status']]>([
			['end sorts first', 1, 2, 'active'],
			['end sorts last', 2, 1, 'ended'],
		])(
			'should break a time tie by event id when the %s',
			(_: string, endOrder: number, startOrder: number, status: Session['status']) => {
				const end: SessionEndEvent = sessionEnd(1, { id: eventId(9000 + endOrder) });
				const start: SessionStartEvent = sessionStart(1, {
					id: eventId(9000 + startOrder),
					reason: 'resume',
				});

				expect(project([end, start], instant(1)).status).toBe(status);
				expect(project([start, end], instant(1)).status).toBe(status);
			},
		);
	});

	describe('session status', () => {
		it('should be active one millisecond before 30 minutes of silence', () => {
			const session: Session = project([sessionStart(0)], instant(30, -1));

			expect(session.status).toBe('active');
		});

		it('should be inactive at exactly 30 minutes of silence', () => {
			const session: Session = project([sessionStart(0)], instant(30));

			expect(session.status).toBe('inactive');
			expect(session.endedAt).toBeUndefined();
		});

		it('should measure the silence from the last event of the session', () => {
			const session: Session = project([sessionStart(0), turnStop(20)], instant(49));

			expect(session.status).toBe('active');
		});

		it('should honor a custom inactivity limit', () => {
			const limits: SessionLimits = { noSignalMs: MINUTE, inactiveMs: 2 * MINUTE };

			expect(project([sessionStart(0)], instant(2, -1), limits).status).toBe('active');
			expect(project([sessionStart(0)], instant(2), limits).status).toBe('inactive');
		});

		it('should be ended when there is a session end, however long the silence', () => {
			const events: AgentVisionEvent[] = [sessionStart(0), sessionEnd(1)];

			expect(project(events, instant(1)).status).toBe('ended');
			expect(project(events, instant(600)).status).toBe('ended');
		});

		it('should not end the session on a turn stop while an agent is still running', () => {
			const session: Session = project(
				[sessionStart(0), agentStart(1), turnStop(2)],
				instant(3),
			);

			expect(session.status).toBe('active');
			expect(callOf(session, 'agent-1').status).toBe('running');
		});

		it('should be active again when a session start follows the session end', () => {
			const events: AgentVisionEvent[] = [
				sessionStart(0),
				sessionEnd(1),
				sessionStart(2, { reason: 'resume' }),
			];

			const session: Session = project(events, instant(3));

			expect(session.status).toBe('active');
			expect(session.endedAt).toBeUndefined();
			expect(session.startedAt).toBe(iso(0));
		});

		it('should use the last session end when the reopened session ends again', () => {
			const events: AgentVisionEvent[] = [
				sessionStart(0),
				sessionEnd(1),
				sessionStart(2),
				sessionEnd(3),
			];

			const session: Session = project(events, instant(4));

			expect(session.status).toBe('ended');
			expect(session.endedAt).toBe(iso(3));
		});
	});

	describe('requests', () => {
		it('should list one request per prompt in time order, keeping the automatic mark', () => {
			const events: AgentVisionEvent[] = [
				request(3, { promptId: 'prompt-2', auto: true }),
				request(1, { promptId: 'prompt-1' }),
				request(2, { promptId: 'prompt-1' }),
			];

			const requests: SessionRequest[] = project(events, instant(4)).requests;

			expect(requests).toEqual([
				{ id: 'prompt-1', time: iso(1), auto: false },
				{ id: 'prompt-2', time: iso(3), auto: true },
			]);
		});

		it('should identify a request by the event id when there is no prompt id', () => {
			const first: RequestEvent = request(1);
			const second: RequestEvent = request(2);

			const requests: SessionRequest[] = project([first, second], instant(3)).requests;

			expect(requests.map((item: SessionRequest): string => item.id)).toEqual([
				first.id,
				second.id,
			]);
		});
	});

	describe('calls', () => {
		it.each<[string, AgentVisionEvent]>([
			['an agent stop', agentStop(1)],
			['an agent call', agentCall(1)],
			['an agent link', agentLink(1)],
		])(
			'should not create a call from %s without an agent start',
			(_: string, event: AgentVisionEvent) => {
				const session: Session = project([event], instant(2));

				expect(session.calls).toEqual([]);
				expect(session.tokensTotal).toEqual(NONE);
			},
		);

		it('should leave caller and description unknown when no agent call matches', () => {
			const session: Session = project([agentStart(1, { promptId: 'prompt-9' })], instant(2));
			const call: AgentCall = callOf(session, 'agent-1');

			expect(call.callerId).toBeUndefined();
			expect(call.description).toBeUndefined();
			expect(call.requestId).toBe('prompt-9');
		});

		it('should prefer the prompt id of the agent call over the one of the agent start', () => {
			const session: Session = project(
				[
					agentCall(1, { promptId: 'prompt-call' }),
					agentStart(2, { promptId: 'prompt-start' }),
				],
				instant(3),
			);

			expect(callOf(session, 'agent-1').requestId).toBe('prompt-call');
		});

		it('should fall back to the prompt id of the agent start when the call has none', () => {
			const session: Session = project(
				[agentCall(1), agentStart(2, { promptId: 'prompt-start' })],
				instant(3),
			);

			expect(callOf(session, 'agent-1').requestId).toBe('prompt-start');
		});

		it('should list calls in start order', () => {
			const session: Session = project(
				[
					agentStart(5, { agentId: 'agent-late' }),
					agentStart(1, { agentId: 'agent-early' }),
				],
				instant(6),
			);

			expect(session.calls.map((call: AgentCall): string => call.id)).toEqual([
				'agent-early',
				'agent-late',
			]);
		});

		it('should keep the chain of callers of a nested subagent', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', agentType: 'lead' }),
					agentStart(2, { agentId: 'agent-lead', agentType: 'lead' }),
					agentCall(3, { toolUseId: 'tool-2', callerId: 'agent-lead' }),
					agentStart(4, { agentId: 'agent-child' }),
				],
				instant(5),
			);

			expect(callOf(session, 'agent-lead').callerId).toBeNull();
			expect(callOf(session, 'agent-child').callerId).toBe('agent-lead');
		});

		it('should match two calls of the same type in call order when there is no link', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', description: 'first task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'second task' }),
					agentStart(3, { agentId: 'agent-a' }),
					agentStart(4, { agentId: 'agent-b' }),
				],
				instant(5),
			);

			expect(descriptions(session)).toEqual([
				['agent-a', 'first task'],
				['agent-b', 'second task'],
			]);
		});

		it('should keep parallel calls of the same type running at the same time', () => {
			const session: Session = project(
				[agentStart(1, { agentId: 'agent-a' }), agentStart(1, { agentId: 'agent-b' })],
				instant(2),
			);

			expect(session.calls.map((call: AgentCall): string => call.status)).toEqual([
				'running',
				'running',
			]);
		});

		it('should replace the queue guess with the link when links arrive last and swapped', () => {
			const session: Session = project(
				[
					agentLink(6, { toolUseId: 'tool-1', agentId: 'agent-b' }),
					agentLink(5, { toolUseId: 'tool-2', agentId: 'agent-a' }),
					agentCall(1, { toolUseId: 'tool-1', description: 'first task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'second task' }),
					agentStart(3, { agentId: 'agent-a' }),
					agentStart(4, { agentId: 'agent-b' }),
				],
				instant(7),
			);

			expect(descriptions(session)).toEqual([
				['agent-a', 'second task'],
				['agent-b', 'first task'],
			]);
		});

		it('should apply a link that is timed before the agent start', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', description: 'first task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'second task' }),
					agentLink(3, { toolUseId: 'tool-2', agentId: 'agent-1' }),
					agentStart(4),
				],
				instant(5),
			);

			expect(callOf(session, 'agent-1').description).toBe('second task');
		});

		it('should remove a linked agent call from the queue', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', description: 'first task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'second task' }),
					agentStart(3, { agentId: 'agent-a' }),
					agentStart(4, { agentId: 'agent-b' }),
					agentLink(5, { toolUseId: 'tool-1', agentId: 'agent-b' }),
				],
				instant(6),
			);

			expect(descriptions(session)).toEqual([
				['agent-a', 'second task'],
				['agent-b', 'first task'],
			]);
		});

		it('should keep only the first link of each agent', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', description: 'first task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'second task' }),
					agentStart(3),
					agentLink(4, { toolUseId: 'tool-1' }),
					agentLink(5, { toolUseId: 'tool-2' }),
				],
				instant(6),
			);

			expect(callOf(session, 'agent-1').description).toBe('first task');
		});

		it('should not take another pending call when the linked agent call is missing', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1' }),
					agentStart(2, { agentId: 'agent-a' }),
					agentLink(3, { toolUseId: 'tool-absent', agentId: 'agent-a' }),
					agentStart(4, { agentId: 'agent-b' }),
				],
				instant(5),
			);

			expect(callOf(session, 'agent-a').callerId).toBeUndefined();
			expect(callOf(session, 'agent-b').callerId).toBeNull();
		});

		it('should match only an agent call of the same agent type', () => {
			const session: Session = project(
				[
					agentCall(1, { toolUseId: 'tool-1', agentType: 'qa', description: 'qa task' }),
					agentCall(2, { toolUseId: 'tool-2', description: 'backend task' }),
					agentStart(3),
				],
				instant(4),
			);

			expect(callOf(session, 'agent-1').description).toBe('backend task');
		});

		it('should not match an agent call made after the agent started', () => {
			const session: Session = project([agentStart(1), agentCall(2)], instant(3));

			expect(callOf(session, 'agent-1').description).toBeUndefined();
		});

		it('should match an agent call with the same time as the agent start', () => {
			const session: Session = project([agentStart(1), agentCall(1)], instant(2));

			expect(callOf(session, 'agent-1').description).toBe('first task');
		});

		it('should use the first start and the last stop of a repeated agent id', () => {
			const session: Session = project(
				[
					agentStart(1),
					agentStart(2),
					agentStop(3),
					agentStop(4, { tokens: tokens(5, 6, 7, 8) }),
				],
				instant(5),
			);

			expect(session.calls).toHaveLength(1);
			expect(callOf(session, 'agent-1')).toMatchObject({
				startedAt: iso(1),
				endedAt: iso(4),
				status: 'done',
				tokens: tokens(5, 6, 7, 8),
			});
		});

		it('should reopen the call when an agent start follows the agent stop', () => {
			const session: Session = project(
				[agentStart(1), agentStop(2), agentStart(3)],
				instant(4),
			);
			const call: AgentCall = callOf(session, 'agent-1');

			expect(call.startedAt).toBe(iso(1));
			expect(call.status).toBe('running');
			expect(call.endedAt).toBeUndefined();
			expect(call.tokens).toBeUndefined();
			expect(session.tokensTotal).toEqual(NONE);
		});

		it('should close a reopened call with the tokens of the new stop', () => {
			const session: Session = project(
				[
					agentStart(1),
					agentStop(2),
					agentStart(3),
					agentStop(4, { tokens: tokens(5, 6, 7, 8) }),
				],
				instant(5),
			);

			expect(callOf(session, 'agent-1')).toMatchObject({ status: 'done', endedAt: iso(4) });
			expect(session.tokensTotal).toEqual(tokens(5, 6, 7, 8));
		});

		it('should correlate a reopened call by its first agent start', () => {
			const session: Session = project(
				[agentStart(1), agentCall(2), agentStop(3), agentStart(4)],
				instant(5),
			);
			const call: AgentCall = callOf(session, 'agent-1');

			expect(call.status).toBe('running');
			expect(call.description).toBeUndefined();
			expect(call.callerId).toBeUndefined();
		});

		it('should keep the call open when its only stop is timed before the start', () => {
			const session: Session = project([agentStop(1), agentStart(2)], instant(3));

			expect(callOf(session, 'agent-1').status).toBe('running');
			expect(callOf(session, 'agent-1').endedAt).toBeUndefined();
		});
	});

	describe('calls without signal', () => {
		it('should keep the call running one millisecond before 15 minutes of silence', () => {
			const session: Session = project([agentStart(0)], instant(15, -1));

			expect(callOf(session, 'agent-1').status).toBe('running');
		});

		it('should mark the call without signal at exactly 15 minutes of silence', () => {
			const session: Session = project([agentStart(0)], instant(15));

			expect(callOf(session, 'agent-1').status).toBe('no_signal');
			expect(callOf(session, 'agent-1').endedAt).toBeUndefined();
			expect(session.status).toBe('active');
		});

		it('should keep the call running while other events of the session arrive', () => {
			const session: Session = project([agentStart(0), turnStop(10)], instant(24));

			expect(callOf(session, 'agent-1').status).toBe('running');
		});

		it('should honor a custom limit without signal', () => {
			const limits: SessionLimits = { noSignalMs: MINUTE, inactiveMs: 5 * MINUTE };

			const before: Session = project([agentStart(0)], instant(1, -1), limits);
			const after: Session = project([agentStart(0)], instant(1), limits);

			expect(callOf(before, 'agent-1').status).toBe('running');
			expect(callOf(after, 'agent-1').status).toBe('no_signal');
		});

		it('should mark the call without signal when the session becomes inactive', () => {
			const limits: SessionLimits = { noSignalMs: 60 * MINUTE, inactiveMs: 30 * MINUTE };

			const session: Session = project([agentStart(0)], instant(30), limits);

			expect(session.status).toBe('inactive');
			expect(callOf(session, 'agent-1').status).toBe('no_signal');
		});

		it('should return the call to done when the stop arrives late', () => {
			const session: Session = project([agentStart(0), agentStop(45)], instant(46));

			expect(callOf(session, 'agent-1').status).toBe('done');
			expect(callOf(session, 'agent-1').endedAt).toBe(iso(45));
		});

		it('should mark an open call without signal as soon as the session ends', () => {
			const session: Session = project([agentStart(0), sessionEnd(1)], instant(1));

			expect(callOf(session, 'agent-1').status).toBe('no_signal');
		});

		it('should mark the call done when the stop arrives after the session end', () => {
			const session: Session = project(
				[agentStart(0), sessionEnd(1), agentStop(2)],
				instant(3),
			);

			expect(session.status).toBe('ended');
			expect(callOf(session, 'agent-1').status).toBe('done');
		});

		it('should keep an earlier open call without signal when the session reopens', () => {
			const session: Session = project(
				[
					agentStart(0, { agentId: 'agent-old' }),
					sessionEnd(1),
					sessionStart(2),
					agentStart(3, { agentId: 'agent-new' }),
				],
				instant(4),
			);

			expect(session.status).toBe('active');
			expect(callOf(session, 'agent-old').status).toBe('no_signal');
			expect(callOf(session, 'agent-new').status).toBe('running');
		});

		it('should run an interrupted call again when a later agent start reopens it', () => {
			const session: Session = project(
				[agentStart(0), sessionEnd(1), sessionStart(2), agentStart(3)],
				instant(4),
			);

			expect(callOf(session, 'agent-1')).toMatchObject({
				startedAt: iso(0),
				status: 'running',
			});
		});
	});

	describe('tokens', () => {
		it('should keep unavailable tokens as null on a finished call and skip them in the total', () => {
			const session: Session = project(
				[
					agentStart(0),
					agentStop(1, { tokens: null, tokensPending: true }),
					turnStop(2, { tokens: null }),
				],
				instant(3),
			);

			expect(callOf(session, 'agent-1').status).toBe('done');
			expect(callOf(session, 'agent-1').tokens).toBeNull();
			expect(session.orchestratorTokens).toBeUndefined();
			expect(session.tokensTotal).toEqual(NONE);
		});

		it('should take the last turn stop with tokens as the orchestrator accumulated value', () => {
			const session: Session = project(
				[
					turnStop(1, { tokens: tokens(1, 1, 1, 1) }),
					turnStop(2, { tokens: tokens(5, 6, 7, 8) }),
					turnStop(3, { tokens: null }),
				],
				instant(4),
			);

			expect(session.orchestratorTokens).toEqual(tokens(5, 6, 7, 8));
			expect(session.tokensTotal).toEqual(tokens(5, 6, 7, 8));
		});

		it('should add each category of the orchestrator and of every finished call', () => {
			const session: Session = project(
				[
					agentStart(1, { agentId: 'agent-a' }),
					agentStart(1, { agentId: 'agent-b' }),
					agentStart(1, { agentId: 'agent-c' }),
					agentStop(2, { agentId: 'agent-a', tokens: tokens(1, 2, 3, 4) }),
					agentStop(2, { agentId: 'agent-b', tokens: tokens(100, 200, 300, 400) }),
					turnStop(3),
				],
				instant(4),
			);

			expect(callOf(session, 'agent-c').tokens).toBeUndefined();
			expect(session.tokensTotal).toEqual(tokens(111, 222, 333, 444));
		});
	});
});

describe('projectSession waiting for the user', () => {
	function waitStart(minute: number, agentId: string | null = null): AgentVisionEvent {
		return { ...base(minute), event: 'wait_start', kind: 'permission', agentId };
	}

	function toolBatch(minute: number, agentId: string | null = null): AgentVisionEvent {
		return { ...base(minute), event: 'tool_batch', agentId };
	}

	function agentStart(minute: number): AgentStartEvent {
		return { ...base(minute), event: 'agent_start', agentId: 'a1', agentType: 'backend' };
	}

	function turnStop(minute: number, runningAgents: number): TurnStopEvent {
		return { ...base(minute), event: 'turn_stop', tokens: null, runningAgents };
	}

	function projected(events: AgentVisionEvent[], minute: number): Session {
		const session: Session | null = projectSession(events, instant(minute));
		if (session === null) throw new Error('expected a session');
		return session;
	}

	it('should keep the session active and the call running while an approval is pending', () => {
		const events: AgentVisionEvent[] = [sessionStart(0), agentStart(1), waitStart(2, 'a1')];

		const session: Session = projected(events, 6 * 60);

		expect(session.status).toBe('active');
		expect(session.calls[0]?.status).toBe('running');
		expect(session.waits?.approvals).toHaveLength(1);
	});

	it('should stop suspending both limits 12 hours after the approval started', () => {
		const events: AgentVisionEvent[] = [sessionStart(0), agentStart(1), waitStart(2, 'a1')];

		const session: Session = projected(events, 2 + 12 * 60);

		expect(session.status).toBe('inactive');
		expect(session.calls[0]?.status).toBe('no_signal');
		expect(session.waits).toBeUndefined();
	});

	it('should count the 15 minutes from the event that ended the wait', () => {
		const events: AgentVisionEvent[] = [
			sessionStart(0),
			agentStart(1),
			waitStart(2, 'a1'),
			toolBatch(100, 'a1'),
		];

		expect(projected(events, 114).calls[0]?.status).toBe('running');
		expect(projected(events, 115).calls[0]?.status).toBe('no_signal');
	});

	it('should keep the session active on the turn of the user but lose the open call at 15 minutes', () => {
		const events: AgentVisionEvent[] = [
			sessionStart(0),
			agentStart(1),
			{ ...base(2), event: 'turn_failed', error: 'server_error' },
		];

		const session: Session = projected(events, 60);

		expect(session.status).toBe('active');
		expect(session.waits?.yourTurnSince).toBe(iso(2));
		expect(session.calls[0]?.status).toBe('no_signal');
	});

	it('should end the wait and the session when the session ends', () => {
		const events: AgentVisionEvent[] = [
			sessionStart(0),
			agentStart(1),
			waitStart(2, 'a1'),
			sessionEnd(3),
		];

		const session: Session = projected(events, 4);

		expect(session.status).toBe('ended');
		expect(session.waits).toBeUndefined();
		expect(session.calls[0]?.status).toBe('no_signal');
	});

	it('should take the orchestrator name from the latest session start that has one', () => {
		const events: AgentVisionEvent[] = [
			sessionStart(0, { agentType: 'tech-lead' }),
			sessionStart(1),
		];

		expect(projected(events, 2).orchestratorType).toBe('tech-lead');
		expect(projected([sessionStart(0)], 1).orchestratorType).toBeUndefined();
	});

	it('should be waiting on the turn only when the turn stop leaves no agent running', () => {
		expect(projected([sessionStart(0), turnStop(1, 1)], 2).waits).toBeUndefined();
		expect(projected([sessionStart(0), turnStop(1, 0)], 2).waits?.yourTurnSince).toBe(iso(1));
	});
});
