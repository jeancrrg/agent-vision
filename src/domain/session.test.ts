import { describe, expect, it } from 'vitest';
import {
	callDurationMs,
	callsByStart,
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
