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
	return teamRoster(session(calls)).agents.find(
		(item: RosterEntry): boolean => item.agentType === agentType,
	);
}

function distinctCalls(count: number): AgentCall[] {
	return Array.from({ length: count }, (_: unknown, index: number): AgentCall =>
		call(`${index + 1}`, `agent-${index + 1}`, index + 1, 'done'),
	);
}

const colorsOf = (calls: AgentCall[]): [string, number | undefined][] =>
	teamRoster(session(calls)).agents.map(({ agentType, color }: RosterEntry) => [
		agentType,
		color,
	]);

describe('teamRoster', () => {
	it('should be empty when the session has no calls', () => {
		expect(teamRoster(session([]))).toEqual({ agents: [], waitingFor: 0 });
	});

	it('should list each called agent once, in order of first call', () => {
		const { agents } = teamRoster(
			session([
				call('3', 'alpha', 3, 'done'),
				call('2', 'beta', 2, 'done'),
				call('1', 'alpha', 1, 'done'),
			]),
		);

		expect(agents.map(({ agentType }: RosterEntry): string => agentType)).toEqual([
			'alpha',
			'beta',
		]);
	});

	it('should repeat the colors from the thirteenth agent on', () => {
		const colors: (number | undefined)[] = colorsOf(distinctCalls(14)).map(
			([, color]: [string, number | undefined]) => color,
		);

		expect(colors).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2]);
	});

	it('should keep the colors of the agents already shown when new ones arrive', () => {
		const before: [string, number | undefined][] = colorsOf(distinctCalls(12));

		expect(colorsOf(distinctCalls(13)).slice(0, 12)).toEqual(before);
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
		);

		expect(waitingFor).toBe(2);
	});
});
