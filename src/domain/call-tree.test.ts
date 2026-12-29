import { describe, expect, it } from 'vitest';
import {
	callerOf,
	callTree,
	callTreeByRequest,
	type RequestTree,
	type TreeNode,
} from './call-tree';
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

describe('callTreeByRequest', () => {
	const at = (minute: number): string =>
		`2026-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;
	const inRequest = (
		id: string,
		minute: number,
		callerId: string | null | undefined,
		requestId: string | undefined,
	): AgentCall => ({ ...call(id, minute, callerId), requestId });
	const withRequests = (calls: AgentCall[]): Session => ({
		...session(calls),
		requests: [
			{ id: 'r1', time: at(0), auto: false },
			{ id: 'r2', time: at(10), auto: true },
			{ id: 'r3', time: at(20), auto: false },
		],
	});
	const shape = (trees: readonly RequestTree[]): unknown[] =>
		trees.map(({ request, tree }: RequestTree) => ({
			id: request.requestId,
			kind: request.kind,
			calls: request.calls.map(
				(entry: RequestTree['request']['calls'][number]): string => entry.call.id,
			),
			orchestrated: ids(tree.orchestrated),
			unlinked: ids(tree.unlinked),
		}));

	it('should return nothing when the session has no requests and no calls', () => {
		expect(callTreeByRequest(session([]))).toEqual([]);
	});

	it('should split root calls by request in request order, keeping requests without calls', () => {
		const trees: RequestTree[] = callTreeByRequest(
			withRequests([inRequest('b', 21, null, 'r3'), inRequest('a', 1, null, 'r1')]),
		);

		expect(shape(trees)).toEqual([
			{ id: 'r1', kind: 'user', calls: ['a'], orchestrated: ['a'], unlinked: [] },
			{ id: 'r2', kind: 'auto', calls: [], orchestrated: [], unlinked: [] },
			{ id: 'r3', kind: 'user', calls: ['b'], orchestrated: ['b'], unlinked: [] },
		]);
	});

	it('should keep a child with a later request inside the tree of its caller', () => {
		const trees: RequestTree[] = callTreeByRequest(
			withRequests([inRequest('a', 1, null, 'r1'), inRequest('child', 21, 'a', 'r3')]),
		);

		expect(shape(trees)).toEqual([
			{ id: 'r1', kind: 'user', calls: ['a', 'child'], orchestrated: ['a'], unlinked: [] },
			{ id: 'r2', kind: 'auto', calls: [], orchestrated: [], unlinked: [] },
			{ id: 'r3', kind: 'user', calls: [], orchestrated: [], unlinked: [] },
		]);
		expect(ids(trees[0]?.tree.orchestrated[0]?.children ?? [])).toEqual(['child']);
	});

	it('should keep the position and occurrence of the whole session for each call', () => {
		const trees: RequestTree[] = callTreeByRequest(
			withRequests([inRequest('a', 1, null, 'r1'), inRequest('b', 21, null, 'r3')]),
		);

		expect(trees[2]?.request.calls).toMatchObject([{ position: 2, occurrence: 2 }]);
	});

	it('should drop an unknown request group when its only call belongs to a caller tree', () => {
		const trees: RequestTree[] = callTreeByRequest({
			...session([inRequest('a', 1, null, 'r1'), inRequest('child', 2, 'a', 'ghost')]),
			requests: [{ id: 'r1', time: at(0), auto: false }],
		});

		expect(shape(trees)).toEqual([
			{ id: 'r1', kind: 'user', calls: ['a', 'child'], orchestrated: ['a'], unlinked: [] },
		]);
	});

	it('should keep an unknown request group when it has a root call of its own', () => {
		const trees: RequestTree[] = callTreeByRequest(
			session([inRequest('a', 1, null, undefined)]),
		);

		expect(shape(trees)).toEqual([
			{ id: undefined, kind: 'unknown', calls: ['a'], orchestrated: ['a'], unlinked: [] },
		]);
	});

	it('should put a call with an unknown caller in the unlinked list of its own request', () => {
		const trees: RequestTree[] = callTreeByRequest(
			withRequests([inRequest('lost', 21, undefined, 'r3')]),
		);

		expect(shape(trees)[2]).toEqual({
			id: 'r3',
			kind: 'user',
			calls: ['lost'],
			orchestrated: [],
			unlinked: ['lost'],
		});
	});
});
