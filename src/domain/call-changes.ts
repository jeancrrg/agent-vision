import type { AgentCall, CallStatus, Session } from './session';

export interface CallChange {
	agentType: string;
	status: CallStatus;
}

function keyOf(session: Session, call: AgentCall): string {
	return JSON.stringify([session.id, call.id]);
}

function changedCalls(previous: readonly Session[], next: readonly Session[]): AgentCall[] {
	const known: Map<string, CallStatus> = new Map<string, CallStatus>(
		previous.flatMap((session: Session): [string, CallStatus][] =>
			session.calls.map((call: AgentCall): [string, CallStatus] => [
				keyOf(session, call),
				call.status,
			]),
		),
	);
	return next.flatMap((session: Session): AgentCall[] =>
		session.calls.filter(
			(call: AgentCall): boolean => known.get(keyOf(session, call)) !== call.status,
		),
	);
}

export function callChanges(previous: readonly Session[], next: readonly Session[]): CallChange[] {
	return changedCalls(previous, next).map(({ agentType, status }: AgentCall): CallChange => ({
		agentType,
		status,
	}));
}

export function lastFinishedCall(previous: Session, next: Session): AgentCall | null {
	if (previous.id !== next.id) return null;
	const endOf = (call: AgentCall): number => Date.parse(call.endedAt ?? call.startedAt);
	return changedCalls([previous], [next])
		.filter((call: AgentCall): boolean => call.status === 'done')
		.reduce(
			(latest: AgentCall | null, call: AgentCall): AgentCall =>
				latest && endOf(latest) > endOf(call) ? latest : call,
			null,
		);
}
