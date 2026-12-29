import { callSequence, type SequenceCall, type SequenceItem } from './call-sequence';
import { callsByStart, type AgentCall, type Session } from './session';

export interface RequestTree {
	request: SequenceItem;
	tree: CallTree;
}

export interface TreeNode {
	call: AgentCall;
	children: TreeNode[];
}

export interface CallTree {
	orchestrated: TreeNode[];
	unlinked: TreeNode[];
}

export type Caller =
	{ kind: 'orchestrator' } | { kind: 'agent'; agentType: string } | { kind: 'unknown' };

export function callTree(session: Session): CallTree {
	const tree: CallTree = { orchestrated: [], unlinked: [] };
	const nodes: Map<string, TreeNode> = new Map<string, TreeNode>();
	for (const call of callsByStart(session.calls)) {
		const node: TreeNode = { call, children: [] };
		const caller: TreeNode | undefined = call.callerId ? nodes.get(call.callerId) : undefined;
		if (caller) caller.children.push(node);
		else if (call.callerId === null) tree.orchestrated.push(node);
		else tree.unlinked.push(node);
		nodes.set(call.id, node);
	}
	return tree;
}

function idsOf(nodes: readonly TreeNode[]): string[] {
	return nodes.flatMap(({ call, children }: TreeNode): string[] => [call.id, ...idsOf(children)]);
}

export function callTreeByRequest(session: Session): RequestTree[] {
	const { orchestrated, unlinked }: CallTree = callTree(session);
	const sequence: SequenceItem[] = callSequence(session);
	const entries: Map<string, SequenceCall> = new Map<string, SequenceCall>(
		sequence.flatMap(({ calls }: SequenceItem): [string, SequenceCall][] =>
			calls.map((entry: SequenceCall): [string, SequenceCall] => [entry.call.id, entry]),
		),
	);
	return sequence
		.map((request: SequenceItem): RequestTree => {
			const belongs = ({ call }: TreeNode): boolean => call.requestId === request.requestId;
			const tree: CallTree = {
				orchestrated: orchestrated.filter(belongs),
				unlinked: unlinked.filter(belongs),
			};
			const calls: SequenceCall[] = idsOf([...tree.orchestrated, ...tree.unlinked]).flatMap(
				(id: string): SequenceCall[] => {
					const entry: SequenceCall | undefined = entries.get(id);
					return entry ? [entry] : [];
				},
			);
			return { request: { ...request, calls }, tree };
		})
		.filter(
			({ request }: RequestTree): boolean =>
				request.kind !== 'unknown' || request.calls.length > 0,
		);
}

export function callerOf(session: Session, { callerId }: AgentCall): Caller {
	if (callerId === null) return { kind: 'orchestrator' };
	const caller: AgentCall | undefined = session.calls.find(
		(call: AgentCall): boolean => call.id === callerId,
	);
	return caller ? { kind: 'agent', agentType: caller.agentType } : { kind: 'unknown' };
}
