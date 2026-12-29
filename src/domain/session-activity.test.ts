import { describe, expect, it } from 'vitest';
import { sessionActivity, type Activity } from './session-activity';
import type { AgentCall, CallStatus, Session } from './session';

function at(minute: number): string {
	return `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;
}

function call(id: string, start: number, status: CallStatus = 'running', end?: number): AgentCall {
	return {
		id,
		agentType: 'alpha',
		status,
		startedAt: at(start),
		...(end === undefined ? {} : { endedAt: at(end) }),
	};
}

function session(calls: AgentCall[]): Session {
	return {
		id: 's1',
		startedAt: at(0),
		lastEventAt: at(59),
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const summary = (calls: AgentCall[]): string[] =>
	sessionActivity(session(calls)).map(
		({ kind, time, call: item }: Activity): string => `${kind} ${item.id} ${time}`,
	);

describe('sessionActivity', () => {
	it('should return nothing when the session has no calls', () => {
		expect(summary([])).toEqual([]);
	});

	it('should report only the start when the call is running', () => {
		expect(summary([call('a', 1)])).toEqual([`started a ${at(1)}`]);
	});

	it('should report only the start when the call has no signal', () => {
		expect(summary([call('a', 1, 'no_signal')])).toEqual([`started a ${at(1)}`]);
	});

	it('should report the end above the start when the call is done', () => {
		expect(summary([call('a', 1, 'done', 5)])).toEqual([
			`finished a ${at(5)}`,
			`started a ${at(1)}`,
		]);
	});

	it('should report only the start when a done call has no end time', () => {
		expect(summary([call('a', 1, 'done')])).toEqual([`started a ${at(1)}`]);
	});

	it('should not report an end when the call is not done even if it has an end time', () => {
		expect(summary([call('a', 1, 'no_signal', 5)])).toEqual([`started a ${at(1)}`]);
	});

	it('should keep the end above the start when both happen at the same moment', () => {
		expect(summary([call('a', 3, 'done', 3)])).toEqual([
			`finished a ${at(3)}`,
			`started a ${at(3)}`,
		]);
	});

	it('should interleave the events of different calls from the most recent to the oldest', () => {
		expect(summary([call('a', 1, 'done', 9), call('b', 4), call('c', 6, 'done', 7)])).toEqual([
			`finished a ${at(9)}`,
			`finished c ${at(7)}`,
			`started c ${at(6)}`,
			`started b ${at(4)}`,
			`started a ${at(1)}`,
		]);
	});

	it('should not change the received session', () => {
		const calls: AgentCall[] = [call('a', 1), call('b', 4)];
		const value: Session = session(calls);

		sessionActivity(value);

		expect(value.calls.map(({ id }: AgentCall): string => id)).toEqual(['a', 'b']);
	});
});
