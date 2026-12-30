import { colorOfAppearance } from './agent-look';
import { callsByStart, type AgentCall, type CallStatus, type Session } from './session';

export type RosterState = CallStatus;

export interface RosterEntry {
	agentType: string;
	state: RosterState;
	lost: boolean;
	call: AgentCall;
	color?: number | undefined;
}

export interface Roster {
	agents: RosterEntry[];
	waitingFor: number;
}

export function teamRoster(session: Session): Roster {
	const calls: AgentCall[] = callsByStart(session.calls);
	// The entry shows the latest call still running or, without one, the latest call.
	const shown: Map<string, AgentCall> = new Map<string, AgentCall>();
	const lost: Set<string> = new Set<string>();
	for (const call of calls) {
		if (call.status === 'running' || shown.get(call.agentType)?.status !== 'running') {
			shown.set(call.agentType, call);
		}
		if (call.status === 'no_signal') lost.add(call.agentType);
	}
	return {
		agents: [...shown].map(([agentType, call]: [string, AgentCall], index: number) => ({
			agentType,
			state: call.status,
			lost: lost.has(agentType),
			call,
			color: colorOfAppearance(index),
		})),
		waitingFor: calls.filter(
			(call: AgentCall): boolean => call.callerId === null && call.status === 'running',
		).length,
	};
}
