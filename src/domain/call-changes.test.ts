import { describe, expect, it } from 'vitest';
import { callChanges } from './call-changes';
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
