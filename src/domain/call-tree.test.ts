import { describe, expect, it } from 'vitest';
import { callerOf, callTree, type TreeNode } from './call-tree';
import type { AgentCall, Session } from './session';

function call(
	id: string,
	minute: number,
	callerId: string | null | undefined,
	agentType: string = 'alpha',
): AgentCall {
	return {
		id,
		agentType,
		callerId,
		startedAt: `2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`,
		status: 'running',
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

const ids = (nodes: readonly TreeNode[]): string[] =>
	nodes.map(({ call: item }: TreeNode): string => item.id);

describe('callTree', () => {
	it('should place orchestrator calls at the root and nested calls under their caller', () => {
		const { orchestrated, unlinked } = callTree(
			session([
				call('grandchild', 3, 'child'),
				call('child', 2, 'first'),
				call('second', 4, null),
				call('first', 1, null),
			]),
		);

		expect(ids(orchestrated)).toEqual(['first', 'second']);
		expect(ids(orchestrated[0]?.children ?? [])).toEqual(['child']);
		expect(ids(orchestrated[0]?.children[0]?.children ?? [])).toEqual(['grandchild']);
		expect(unlinked).toEqual([]);
	});

	it('should never place a call with an unknown caller under the orchestrator', () => {
		const { orchestrated, unlinked } = callTree(
			session([
				call('undefined-caller', 1, undefined),
				call('missing-caller', 2, 'ghost'),
				call('child-of-unlinked', 3, 'missing-caller'),
			]),
		);

		expect(orchestrated).toEqual([]);
		expect(ids(unlinked)).toEqual(['undefined-caller', 'missing-caller']);
		expect(ids(unlinked[1]?.children ?? [])).toEqual(['child-of-unlinked']);
	});
});

describe('callerOf', () => {
	const calls: AgentCall[] = [
		call('root', 1, null, 'beta'),
		call('child', 2, 'root'),
		call('ghost-child', 3, 'ghost'),
		call('no-caller', 4, undefined),
	];

	it('should name the orchestrator when the caller is null', () => {
		expect(callerOf(session(calls), calls[0]!)).toEqual({ kind: 'orchestrator' });
	});

	it('should name the calling agent when the caller is in the session', () => {
		expect(callerOf(session(calls), calls[1]!)).toEqual({ kind: 'agent', agentType: 'beta' });
	});

	it('should be unknown when the caller is missing or undefined', () => {
		expect(callerOf(session(calls), calls[2]!)).toEqual({ kind: 'unknown' });
		expect(callerOf(session(calls), calls[3]!)).toEqual({ kind: 'unknown' });
	});
});
