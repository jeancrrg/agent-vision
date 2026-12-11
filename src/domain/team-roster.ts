import { callsByStart, type AgentCall, type CallStatus, type Session } from './session';

export type RosterState = CallStatus | 'never_called';

export interface RosterEntry {
	agentType: string;
	state: RosterState;
	lost: boolean;
	call?: AgentCall | undefined;
}

export interface Roster {
	agents: RosterEntry[];
	waitingFor: number;
}

function entryOf(agentType: string, calls: readonly AgentCall[]): RosterEntry {
	const own: AgentCall[] = calls.filter(
		(call: AgentCall): boolean => call.agentType === agentType,
	);
	const call: AgentCall | undefined =
		own.findLast((item: AgentCall): boolean => item.status === 'running') ?? own.at(-1);
	const lost: boolean = own.some((item: AgentCall): boolean => item.status === 'no_signal');
	return { agentType, state: call?.status ?? 'never_called', lost, call };
}

export function teamRoster(session: Session, team: readonly string[]): Roster {
	const calls: AgentCall[] = callsByStart(session.calls);
	const names: Set<string> = new Set<string>([
		...team,
		...calls.map((call: AgentCall): string => call.agentType),
	]);
	return {
		agents: [...names].map((agentType: string): RosterEntry => entryOf(agentType, calls)),
		waitingFor: calls.filter(
			(call: AgentCall): boolean => call.callerId === null && call.status === 'running',
		).length,
	};
}
