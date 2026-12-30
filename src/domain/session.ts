import type { Tokens } from '../contract/event';
import type { SessionWaits } from './session-waits';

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
	orchestratorType?: string | undefined;
	waits?: SessionWaits | undefined;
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

const DAY_WINDOW_MS: number = 12 * 60 * 60 * 1000;

export function dayCut(now: Date): number {
	const startOfDay: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	return Math.min(startOfDay.getTime(), now.getTime() - DAY_WINDOW_MS);
}

export function selectableSessions(sessions: readonly Session[], now: Date): Session[] {
	const cut: number = dayCut(now);
	const nextDay: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
	const finishedToday: Session[] = sessions
		.filter(
			(session: Session): boolean =>
				session.status !== 'active' &&
				Date.parse(session.lastEventAt) >= cut &&
				Date.parse(session.lastEventAt) < nextDay.getTime(),
		)
		.sort(
			(first: Session, second: Session): number =>
				Date.parse(second.lastEventAt) - Date.parse(first.lastEventAt),
		);
	return [...sessionsInProgress(sessions), ...finishedToday];
}

export interface SessionChoice {
	id: string;
	byUser: boolean;
}

export function currentSession(
	sessions: readonly Session[],
	choice: SessionChoice | null,
): SessionChoice | null {
	if (choice?.byUser) return choice;
	const chosen: Session | undefined = sessions.find(
		(session: Session): boolean => session.id === choice?.id,
	);
	if (chosen?.status === 'active') return choice;
	const next: Session | undefined =
		sessionsInProgress(sessions)[0] ??
		chosen ??
		[...sessions].sort(
			(first: Session, second: Session): number =>
				Date.parse(second.lastEventAt) - Date.parse(first.lastEventAt),
		)[0];
	return next ? { id: next.id, byUser: false } : null;
}

export function callDurationMs({ startedAt, endedAt }: AgentCall, now: Date): number {
	const end: number = endedAt === undefined ? now.getTime() : Date.parse(endedAt);
	return Math.max(0, end - Date.parse(startedAt));
}

export function tokenTotal({ input, output, cacheRead, cacheWrite }: Tokens): number {
	return input + output + cacheRead + cacheWrite;
}
