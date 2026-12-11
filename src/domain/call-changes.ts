import type { AgentCall, CallStatus, Session } from './session';

export interface CallChange {
	agentType: string;
	status: CallStatus;
}

function keyOf(session: Session, call: AgentCall): string {
	return JSON.stringify([session.id, call.id]);
}

export function callChanges(previous: readonly Session[], next: readonly Session[]): CallChange[] {
	const known: Map<string, CallStatus> = new Map<string, CallStatus>(
		previous.flatMap((session: Session): [string, CallStatus][] =>
			session.calls.map((call: AgentCall): [string, CallStatus] => [
				keyOf(session, call),
				call.status,
			]),
		),
	);
	return next.flatMap((session: Session): CallChange[] =>
		session.calls
			.filter((call: AgentCall): boolean => known.get(keyOf(session, call)) !== call.status)
			.map(({ agentType, status }: AgentCall): CallChange => ({ agentType, status })),
	);
}
