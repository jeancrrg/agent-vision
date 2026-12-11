import type { Tokens } from '../contract/event';

export type SessionStatus = 'active' | 'inactive' | 'ended';

export type CallStatus = 'running' | 'done' | 'no_signal';

export interface SessionLimits {
	noSignalMs: number;
	inactiveMs: number;
}

export interface AgentCall {
	id: string;
	agentType: string;
	callerId?: string | null | undefined;
	requestId?: string | undefined;
	description?: string | undefined;
	startedAt: string;
	endedAt?: string | undefined;
	status: CallStatus;
	tokens?: Tokens | null | undefined;
}

export interface SessionRequest {
	id: string;
	time: string;
	auto: boolean;
}

export interface Session {
	id: string;
	startedAt: string;
	lastEventAt: string;
	endedAt?: string | undefined;
	status: SessionStatus;
	requests: SessionRequest[];
	calls: AgentCall[];
	orchestratorTokens?: Tokens | undefined;
	tokensTotal: Tokens;
}

export const DEFAULT_SESSION_LIMITS: SessionLimits = {
	noSignalMs: 15 * 60 * 1000,
	inactiveMs: 30 * 60 * 1000,
};
