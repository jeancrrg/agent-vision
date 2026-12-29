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

export function callsByStart(calls: readonly AgentCall[]): AgentCall[] {
	return [...calls].sort(
		(first: AgentCall, second: AgentCall): number =>
			Date.parse(first.startedAt) - Date.parse(second.startedAt),
	);
}

export function sessionsInProgress(sessions: readonly Session[]): Session[] {
	return sessions
		.filter((session: Session): boolean => session.status === 'active')
		.sort(
			(first: Session, second: Session): number =>
				Date.parse(second.lastEventAt) - Date.parse(first.lastEventAt),
		);
}

function sameLocalDay(iso: string, now: Date): boolean {
	const date: Date = new Date(iso);
	return (
		date.getFullYear() === now.getFullYear() &&
		date.getMonth() === now.getMonth() &&
		date.getDate() === now.getDate()
	);
}

export function selectableSessions(sessions: readonly Session[], now: Date): Session[] {
	const finishedToday: Session[] = sessions
		.filter(
			(session: Session): boolean =>
				session.status !== 'active' && sameLocalDay(session.lastEventAt, now),
		)
		.sort(
			(first: Session, second: Session): number =>
				Date.parse(second.lastEventAt) - Date.parse(first.lastEventAt),
		);
	return [...sessionsInProgress(sessions), ...finishedToday];
}

export function callDurationMs({ startedAt, endedAt }: AgentCall, now: Date): number {
	const end: number = endedAt === undefined ? now.getTime() : Date.parse(endedAt);
	return Math.max(0, end - Date.parse(startedAt));
}

export function tokenTotal({ input, output, cacheRead, cacheWrite }: Tokens): number {
	return input + output + cacheRead + cacheWrite;
}
