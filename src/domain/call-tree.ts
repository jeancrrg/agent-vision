import { callsByStart, type AgentCall, type Session } from './session';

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

export function callerOf(session: Session, { callerId }: AgentCall): Caller {
	if (callerId === null) return { kind: 'orchestrator' };
	const caller: AgentCall | undefined = session.calls.find(
		(call: AgentCall): boolean => call.id === callerId,
	);
	return caller ? { kind: 'agent', agentType: caller.agentType } : { kind: 'unknown' };
}
