import { describe, expect, it } from 'vitest';
import { callChanges, lastFinishedCall } from './call-changes';
import type { AgentCall, CallStatus, Session } from './session';

function call(id: string, status: CallStatus, agentType: string = 'alpha'): AgentCall {
	return { id, agentType, status, startedAt: '2026-01-01T10:00:00.000Z' };
}

function session(id: string, calls: AgentCall[]): Session {
	return {
		id,
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:00:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

describe('callChanges', () => {
	it('should report a new call and a call whose status changed', () => {
		const previous: Session[] = [session('s1', [call('1', 'running')])];
		const next: Session[] = [session('s1', [call('1', 'done'), call('2', 'running', 'beta')])];

		expect(callChanges(previous, next)).toEqual([
			{ agentType: 'alpha', status: 'done' },
			{ agentType: 'beta', status: 'running' },
		]);
	});

	it('should report nothing when no status changed', () => {
		const sessions: Session[] = [session('s1', [call('1', 'running')])];

		expect(callChanges(sessions, sessions)).toEqual([]);
	});

	it('should treat the same call id in another session as a different call', () => {
		const previous: Session[] = [session('s1', [call('1', 'running')])];
		const next: Session[] = [...previous, session('s2', [call('1', 'running')])];

		expect(callChanges(previous, next)).toEqual([{ agentType: 'alpha', status: 'running' }]);
	});

	it('should report nothing when a call disappears', () => {
		expect(callChanges([session('s1', [call('1', 'running')])], [])).toEqual([]);
	});
});

describe('lastFinishedCall', () => {
	const done = (id: string, endedAt?: string): AgentCall => ({
		...call(id, 'done'),
		...(endedAt ? { endedAt } : {}),
	});

	it('should return the call that finished between the two readings', () => {
		const ended: AgentCall = done('1', '2026-01-01T10:01:00.000Z');

		expect(
			lastFinishedCall(session('s1', [call('1', 'running')]), session('s1', [ended])),
		).toEqual(ended);
	});

	it('should return a call that started and finished between the two readings', () => {
		const ended: AgentCall = done('1', '2026-01-01T10:01:00.000Z');

		expect(lastFinishedCall(session('s1', []), session('s1', [ended]))).toEqual(ended);
	});

	it('should return a lost call when its end arrives late', () => {
		const ended: AgentCall = done('1', '2026-01-01T10:20:00.000Z');

		expect(
			lastFinishedCall(session('s1', [call('1', 'no_signal')]), session('s1', [ended])),
		).toEqual(ended);
	});

	it('should return null when the call was already done', () => {
		const ended: AgentCall = done('1', '2026-01-01T10:01:00.000Z');

		expect(lastFinishedCall(session('s1', [ended]), session('s1', [ended]))).toBeNull();
	});

	it.each<CallStatus>(['running', 'no_signal'])(
		'should return null when the only change is a call that is %s',
		(status: CallStatus) => {
			expect(
				lastFinishedCall(session('s1', []), session('s1', [call('1', status)])),
			).toBeNull();
		},
	);

	it('should return null when the sessions are different', () => {
		expect(
			lastFinishedCall(
				session('s1', []),
				session('s2', [done('1', '2026-01-01T10:01:00.000Z')]),
			),
		).toBeNull();
	});

	it('should return the one that ended last when several finish at once', () => {
		const late: AgentCall = done('late', '2026-01-01T10:05:00.000Z');
		const early: AgentCall = done('early', '2026-01-01T10:02:00.000Z');

		expect(lastFinishedCall(session('s1', []), session('s1', [late, early]))?.id).toBe('late');
		expect(lastFinishedCall(session('s1', []), session('s1', [early, late]))?.id).toBe('late');
	});

	it('should take the later entry when two calls end at the same moment', () => {
		const first: AgentCall = done('first', '2026-01-01T10:02:00.000Z');
		const second: AgentCall = done('second', '2026-01-01T10:02:00.000Z');

		expect(lastFinishedCall(session('s1', []), session('s1', [first, second]))?.id).toBe(
			'second',
		);
	});

	it('should order by the start time when a done call has no end time', () => {
		const bare: AgentCall = done('bare');
		const earlier: AgentCall = {
			...done('earlier', '2026-01-01T09:00:00.000Z'),
			startedAt: '2026-01-01T08:59:00.000Z',
		};

		expect(lastFinishedCall(session('s1', []), session('s1', [bare, earlier]))?.id).toBe(
			'bare',
		);
	});
});
