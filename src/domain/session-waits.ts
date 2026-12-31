import type { WaitKind } from '../contract/constants';
import type { AgentVisionEvent, TurnStopEvent } from '../contract/event';

export interface ApprovalWait {
	kind: WaitKind;
	agentId: string | null;
	since: string;
}

export interface SessionWaits {
	approvals: ApprovalWait[];
	yourTurnSince?: string | undefined;
}

const WAIT_LIMIT_MS: number = 12 * 60 * 60 * 1000;

interface State {
	approvals: Map<string | null, ApprovalWait>;
	running: Set<string>;
	yourTurnSince: string | undefined;
}

function stopTurn(state: State, turn: TurnStopEvent): void {
	state.approvals.delete(null);
	if (turn.runningAgents === 0) state.approvals.clear();
	const busy: number = turn.runningAgents ?? state.running.size;
	if (busy === 0) state.yourTurnSince = turn.time;
}

function apply(state: State, event: AgentVisionEvent): void {
	switch (event.event) {
		case 'wait_start':
			state.approvals.set(event.agentId, {
				kind: event.kind,
				agentId: event.agentId,
				since: event.time,
			});
			break;
		case 'tool_batch':
			state.approvals.delete(event.agentId);
			break;
		case 'agent_start':
			state.running.add(event.agentId);
			break;
		case 'agent_stop':
			state.running.delete(event.agentId);
			state.approvals.delete(event.agentId);
			break;
		case 'turn_stop':
			stopTurn(state, event);
			break;
		case 'interrupt':
			state.approvals.delete(null);
			if (event.origin === 'user') state.yourTurnSince = event.time;
			break;
		case 'turn_failed':
			state.approvals.delete(null);
			state.yourTurnSince = event.time;
			break;
		case 'request':
			state.approvals.delete(null);
			state.yourTurnSince = undefined;
			break;
		case 'session_start':
		case 'session_end':
			state.approvals.clear();
			state.running.clear();
			state.yourTurnSince = undefined;
			break;
	}
}

export function sessionWaits(
	ordered: readonly AgentVisionEvent[],
	now: Date,
): SessionWaits | undefined {
	const state: State = { approvals: new Map(), running: new Set(), yourTurnSince: undefined };
	for (const event of ordered) apply(state, event);

	const open = (since: string): boolean => now.getTime() - Date.parse(since) < WAIT_LIMIT_MS;
	const approvals: ApprovalWait[] = [...state.approvals.values()].filter(
		({ since }: ApprovalWait): boolean => open(since),
	);
	const yourTurnSince: string | undefined =
		state.yourTurnSince !== undefined && open(state.yourTurnSince)
			? state.yourTurnSince
			: undefined;
	if (approvals.length === 0 && yourTurnSince === undefined) return undefined;
	return { approvals, yourTurnSince };
}
