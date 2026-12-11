import { describe, expect, it } from 'vitest';
import type { AgentCall, CallStatus, Session } from './session';
import { teamRoster, type RosterEntry } from './team-roster';

function call(
	id: string,
	agentType: string,
	minute: number,
	status: CallStatus,
	callerId: string | null = null,
): AgentCall {
	return {
		id,
		agentType,
		callerId,
		status,
		startedAt: `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`,
	};
}

function session(calls: AgentCall[]): Session {
	return {
		id: 's1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:30:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

function entry(calls: AgentCall[], agentType: string): RosterEntry | undefined {
	return teamRoster(session(calls), ['alpha', 'beta']).agents.find(
		(item: RosterEntry): boolean => item.agentType === agentType,
	);
}

describe('teamRoster', () => {
	it('should list every team agent as never called when the session has no calls', () => {
		const { agents, waitingFor } = teamRoster(session([]), ['alpha', 'beta']);

		expect(
			agents.map(({ agentType, state, lost }: RosterEntry): unknown[] => [
				agentType,
				state,
				lost,
			]),
		).toEqual([
			['alpha', 'never_called', false],
			['beta', 'never_called', false],
		]);
		expect(waitingFor).toBe(0);
	});

	it('should include a called agent that is not part of the team', () => {
		const { agents } = teamRoster(session([call('1', 'outsider', 1, 'done')]), ['alpha']);

		expect(agents.map(({ agentType }: RosterEntry): string => agentType)).toEqual([
			'alpha',
			'outsider',
		]);
	});

	it('should show the running call when a later call of the same agent is done', () => {
		const found: RosterEntry | undefined = entry(
			[call('1', 'alpha', 1, 'running'), call('2', 'alpha', 2, 'done')],
			'alpha',
		);

		expect(found?.state).toBe('running');
		expect(found?.call?.id).toBe('1');
	});

	it('should show the latest call when no call of the agent is running', () => {
		const found: RosterEntry | undefined = entry(
			[call('2', 'alpha', 2, 'no_signal'), call('1', 'alpha', 1, 'done')],
			'alpha',
		);

		expect(found?.state).toBe('no_signal');
		expect(found?.lost).toBe(true);
		expect(found?.call?.id).toBe('2');
	});

	it('should keep the lost mark when a lost agent is running or done again', () => {
		const lost: AgentCall = call('1', 'alpha', 1, 'no_signal');

		expect(entry([lost, call('2', 'alpha', 2, 'running')], 'alpha')).toMatchObject({
			state: 'running',
			lost: true,
		});
		expect(entry([lost, call('2', 'alpha', 2, 'done')], 'alpha')).toMatchObject({
			state: 'done',
			lost: true,
		});
	});

	it('should count only running orchestrator calls as awaited', () => {
		const { waitingFor } = teamRoster(
			session([
				call('1', 'alpha', 1, 'running'),
				call('2', 'beta', 2, 'running'),
				call('3', 'alpha', 3, 'running', '2'),
				call('4', 'beta', 4, 'done'),
				call('5', 'beta', 5, 'no_signal'),
			]),
			[],
		);

		expect(waitingFor).toBe(2);
	});
});
