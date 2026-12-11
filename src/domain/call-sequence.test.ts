import { describe, expect, it } from 'vitest';
import { callSequence, type SequenceCall, type SequenceItem } from './call-sequence';
import type { AgentCall, Session, SessionRequest } from './session';

function at(second: number): string {
	return new Date(Date.parse('2026-01-01T10:00:00.000Z') + second * 1000).toISOString();
}

function call(
	id: string,
	start: number,
	end: number | null,
	overrides: Partial<AgentCall> = {},
): AgentCall {
	return {
		id,
		agentType: 'alpha',
		callerId: null,
		requestId: 'r1',
		startedAt: at(start),
		endedAt: end === null ? undefined : at(end),
		status: end === null ? 'running' : 'done',
		...overrides,
	};
}

function session(calls: AgentCall[], requests?: SessionRequest[]): Session {
	return {
		id: 's1',
		startedAt: at(0),
		lastEventAt: at(600),
		status: 'active',
		requests: requests ?? [{ id: 'r1', time: at(1), auto: false }],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

function groupsOf(value: Session): Record<string, number | undefined> {
	return Object.fromEntries(
		callSequence(value)
			.flatMap(({ calls }: SequenceItem): SequenceCall[] => calls)
			.map(({ call: item, parallelGroup }: SequenceCall): [string, number | undefined] => [
				item.id,
				parallelGroup,
			]),
	);
}

describe('callSequence', () => {
	it('should number calls in start order across requests', () => {
		const value: Session = session(
			[
				call('c', 40, 50, { requestId: 'r2' }),
				call('a', 10, 20),
				call('b', 30, 35, { requestId: 'r1' }),
			],
			[
				{ id: 'r1', time: at(1), auto: false },
				{ id: 'r2', time: at(38), auto: false },
			],
		);

		const items: SequenceItem[] = callSequence(value);

		expect(items.map(({ number }: SequenceItem): number | undefined => number)).toEqual([1, 2]);
		expect(
			items.flatMap(({ calls }: SequenceItem): string[] =>
				calls.map(
					({ call: item, position }: SequenceCall): string => `${position}:${item.id}`,
				),
			),
		).toEqual(['1:a', '2:b', '3:c']);
	});

	it('should count the occurrence of each agent across requests', () => {
		const value: Session = session([
			call('a', 10, 20),
			call('b', 30, 35, { agentType: 'beta' }),
			call('c', 40, 50),
		]);

		expect(
			callSequence(value)[0]?.calls.map(({ occurrence }: SequenceCall): number => occurrence),
		).toEqual([1, 1, 2]);
	});

	it('should mark an automatic request without counting it among user requests', () => {
		const value: Session = session(
			[],
			[
				{ id: 'r1', time: at(1), auto: false },
				{ id: 'auto', time: at(2), auto: true },
				{ id: 'r2', time: at(3), auto: false },
			],
		);

		expect(
			callSequence(value).map(({ kind, number }: SequenceItem): unknown[] => [kind, number]),
		).toEqual([
			['user', 1],
			['auto', undefined],
			['user', 2],
		]);
	});

	it('should keep calls of an unlisted request in an unidentified group at the first call time', () => {
		const value: Session = session([
			call('a', 10, 20),
			call('orphan', 30, 40, { requestId: undefined }),
		]);

		const unknown: SequenceItem | undefined = callSequence(value)[1];

		expect(unknown?.kind).toBe('unknown');
		expect(unknown?.time).toBe(at(30));
		expect(unknown?.number).toBeUndefined();
	});

	it('should return no items when there are no requests nor calls', () => {
		expect(callSequence(session([], []))).toEqual([]);
	});

	it('should group calls of the same caller and request that overlap in time', () => {
		const value: Session = session([call('a', 10, 50), call('b', 12, 40)]);

		expect(groupsOf(value)).toEqual({ a: 1, b: 1 });
	});

	it('should not group a call that starts exactly when the previous one ends', () => {
		const value: Session = session([call('a', 10, 20), call('b', 20, 30)]);

		expect(groupsOf(value)).toEqual({ a: undefined, b: undefined });
	});

	it('should keep one group while at least one earlier call is still open', () => {
		const value: Session = session([call('a', 10, null), call('b', 12, 15), call('c', 30, 40)]);

		expect(groupsOf(value)).toEqual({ a: 1, b: 1, c: 1 });
	});

	it('should give a different number to each parallel group', () => {
		const value: Session = session([
			call('a', 10, 20),
			call('b', 11, 20),
			call('c', 30, 40),
			call('d', 31, 40),
		]);

		expect(groupsOf(value)).toEqual({ a: 1, b: 1, c: 2, d: 2 });
	});

	it('should not group calls of different callers or different requests', () => {
		const value: Session = session(
			[
				call('a', 10, null),
				call('nested', 11, null, { callerId: 'a' }),
				call('other', 12, null, { requestId: 'r2' }),
			],
			[
				{ id: 'r1', time: at(1), auto: false },
				{ id: 'r2', time: at(2), auto: false },
			],
		);

		expect(groupsOf(value)).toEqual({ a: undefined, nested: undefined, other: undefined });
	});

	it('should not group calls with an unknown caller or request', () => {
		const value: Session = session([
			call('a', 10, null, { callerId: undefined }),
			call('b', 11, null, { callerId: undefined }),
			call('c', 12, null, { requestId: undefined }),
			call('d', 13, null, { requestId: undefined }),
		]);

		expect(Object.values(groupsOf(value))).toEqual([
			undefined,
			undefined,
			undefined,
			undefined,
		]);
	});

	it('should not group a call without signal with a later call', () => {
		const value: Session = session([
			call('lost', 10, null, { status: 'no_signal' }),
			call('b', 300, null),
		]);

		expect(groupsOf(value)).toEqual({ lost: undefined, b: undefined });
	});
});
