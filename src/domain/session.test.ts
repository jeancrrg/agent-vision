import { describe, expect, it } from 'vitest';
import {
	callDurationMs,
	callsByStart,
	currentSession,
	dayCut,
	selectableSessions,
	sessionsInProgress,
	tokenTotal,
	type AgentCall,
	type Session,
	type SessionStatus,
} from './session';

function call(id: string, startedAt: string, endedAt?: string): AgentCall {
	return { id, agentType: 'alpha', startedAt, endedAt, status: endedAt ? 'done' : 'running' };
}

function session(id: string, status: SessionStatus, lastEventAt: string): Session {
	return {
		id,
		status,
		startedAt: '2026-01-01T09:00:00.000Z',
		lastEventAt,
		requests: [],
		calls: [],
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

describe('callsByStart', () => {
	it('should order calls by start time without changing the received list', () => {
		const calls: AgentCall[] = [
			call('late', '2026-01-01T10:02:00.000Z'),
			call('early', '2026-01-01T10:01:00.000Z'),
		];

		expect(callsByStart(calls).map(({ id }: AgentCall): string => id)).toEqual([
			'early',
			'late',
		]);
		expect(calls[0]?.id).toBe('late');
	});
});

describe('sessionsInProgress', () => {
	it('should keep only active sessions, the most recent first', () => {
		const sessions: Session[] = [
			session('older', 'active', '2026-01-01T10:00:00.000Z'),
			session('ended', 'ended', '2026-01-01T10:09:00.000Z'),
			session('inactive', 'inactive', '2026-01-01T10:08:00.000Z'),
			session('newer', 'active', '2026-01-01T10:05:00.000Z'),
		];

		expect(sessionsInProgress(sessions).map(({ id }: Session): string => id)).toEqual([
			'newer',
			'older',
		]);
	});

	it('should return an empty list when no session is active', () => {
		expect(sessionsInProgress([session('a', 'ended', '2026-01-01T10:00:00.000Z')])).toEqual([]);
	});
});

describe('callDurationMs', () => {
	const now: Date = new Date('2026-01-01T10:01:30.000Z');

	it('should count up to now when the call has no end', () => {
		expect(callDurationMs(call('a', '2026-01-01T10:00:00.000Z'), now)).toBe(90_000);
	});

	it('should use the end time when the call has ended', () => {
		const ended: AgentCall = call('a', '2026-01-01T10:00:00.000Z', '2026-01-01T10:00:20.000Z');

		expect(callDurationMs(ended, now)).toBe(20_000);
	});

	it('should never be negative when the start is ahead of now', () => {
		expect(callDurationMs(call('a', '2026-01-01T11:00:00.000Z'), now)).toBe(0);
	});
});

describe('tokenTotal', () => {
	it('should add the four token categories', () => {
		expect(tokenTotal({ input: 1, output: 20, cacheRead: 300, cacheWrite: 4000 })).toBe(4321);
	});
});

describe('selectableSessions', () => {
	const now: Date = new Date(2026, 0, 2, 15, 0, 0);
	const local = (day: number, hour: number): string =>
		new Date(2026, 0, day, hour, 0, 0).toISOString();
	const idsOf = (sessions: readonly Session[]): string[] =>
		selectableSessions(sessions, now).map(({ id }: Session): string => id);

	it('should return nothing when there are no sessions', () => {
		expect(idsOf([])).toEqual([]);
	});

	it('should list sessions in progress before the ones finished today', () => {
		expect(
			idsOf([
				session('ended', 'ended', local(2, 14)),
				session('live', 'active', local(2, 9)),
			]),
		).toEqual(['live', 'ended']);
	});

	it.each<SessionStatus>(['ended', 'inactive'])(
		'should include a session that is %s when its last event is today',
		(status: SessionStatus) => {
			expect(idsOf([session('s', status, local(2, 0))])).toEqual(['s']);
		},
	);

	it.each<SessionStatus>(['ended', 'inactive'])(
		'should leave out a session that is %s when its last event is from another day',
		(status: SessionStatus) => {
			expect(idsOf([session('s', status, local(1, 23))])).toEqual([]);
		},
	);

	it.each([
		['another month', new Date(2026, 1, 2, 10).toISOString()],
		['another year', new Date(2025, 0, 2, 10).toISOString()],
	])('should leave out a finished session when it ended in %s', (_: string, time: string) => {
		expect(idsOf([session('s', 'ended', time)])).toEqual([]);
	});

	it('should keep an active session when its last event is from another day', () => {
		expect(idsOf([session('s', 'active', local(1, 23))])).toEqual(['s']);
	});

	it('should order each group from the most recent without changing the received list', () => {
		const sessions: Session[] = [
			session('old-end', 'ended', local(2, 8)),
			session('old-live', 'active', local(2, 10)),
			session('new-end', 'inactive', local(2, 13)),
			session('new-live', 'active', local(2, 14)),
		];

		expect(idsOf(sessions)).toEqual(['new-live', 'old-live', 'new-end', 'old-end']);
		expect(sessions[0]?.id).toBe('old-end');
	});
});

describe('dayCut', () => {
	it.each<[string, Date, Date]>([
		['12 hours back in the morning', new Date(2026, 0, 2, 3, 0), new Date(2026, 0, 1, 15, 0)],
		[
			'the start of the day in the afternoon',
			new Date(2026, 0, 2, 15, 0),
			new Date(2026, 0, 2, 0, 0),
		],
	])('should cut at %s', (_: string, now: Date, cut: Date) => {
		expect(dayCut(now)).toBe(cut.getTime());
	});
});

describe('currentSession', () => {
	const older: Session = session('older', 'active', '2026-01-01T10:00:00.000Z');
	const newer: Session = session('newer', 'active', '2026-01-01T10:05:00.000Z');

	it('should return nothing when there are no sessions', () => {
		expect(currentSession([], null)).toBeNull();
	});

	it('should pick the session in progress with the latest event when nothing was chosen', () => {
		expect(currentSession([older, newer], null)).toEqual({ id: 'newer', byUser: false });
	});

	it('should keep the automatic choice while it is in progress', () => {
		expect(currentSession([older, newer], { id: 'older', byUser: false })).toEqual({
			id: 'older',
			byUser: false,
		});
	});

	it.each<SessionStatus>(['ended', 'inactive'])(
		'should leave the automatic choice when it becomes %s and another is in progress',
		(status: SessionStatus) => {
			const finished: Session = session('older', status, '2026-01-01T10:09:00.000Z');

			expect(currentSession([finished, newer], { id: 'older', byUser: false })).toEqual({
				id: 'newer',
				byUser: false,
			});
		},
	);

	it('should keep the finished choice when no session is in progress', () => {
		const chosen: Session = session('chosen', 'ended', '2026-01-01T10:00:00.000Z');
		const latest: Session = session('latest', 'ended', '2026-01-01T10:09:00.000Z');

		expect(currentSession([chosen, latest], { id: 'chosen', byUser: false })?.id).toBe(
			'chosen',
		);
		expect(currentSession([chosen, latest], null)?.id).toBe('latest');
	});

	it('should keep the choice of the user even when it is not in the list', () => {
		expect(currentSession([newer], { id: 'gone', byUser: true })).toEqual({
			id: 'gone',
			byUser: true,
		});
	});
});
