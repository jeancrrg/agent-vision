import type { AgentVisionEvent, Tokens } from '../../contract/event';
import { CONTRACT_VERSION } from '../../contract/version';
import { projectSession } from '../../domain/project-session';
import type { Session } from '../../domain/session';
import type { Clock } from '../../ports/clock';
import type { LiveFeed, LiveUpdate } from '../../ports/live-feed';
import { DEMO_AGENTS } from './demo-project';

const REFRESH_MS: number = 2000;

type Detail<Event> = Event extends AgentVisionEvent
	? Omit<Event, 'v' | 'id' | 'time' | 'source' | 'collector' | 'session'>
	: never;

type DemoEvent = [secondsAgo: number, detail: Detail<AgentVisionEvent>];

interface DemoCall {
	agentId: string;
	agentType: string;
	callerId: string | null;
	promptId: string;
	description: string;
	startedAgo: number;
	endedAgo?: number;
	tokens?: Tokens | null;
}

function tokens(input: number, output: number, cacheRead: number, cacheWrite: number): Tokens {
	return { input, output, cacheRead, cacheWrite };
}

function callEvents(call: DemoCall): DemoEvent[] {
	const { agentId, agentType, callerId, promptId, description, startedAgo, endedAgo }: DemoCall =
		call;
	const toolUseId: string = `tool-${agentId}`;
	const events: DemoEvent[] = [
		[
			startedAgo + 2,
			{ event: 'agent_call', toolUseId, agentType, callerId, description, promptId },
		],
		[startedAgo + 1, { event: 'agent_link', toolUseId, agentId, agentType }],
		[startedAgo, { event: 'agent_start', agentId, agentType, promptId }],
	];
	if (endedAgo !== undefined) {
		events.push([endedAgo, { event: 'agent_stop', agentId, tokens: call.tokens ?? null }]);
	}
	return events;
}

const FIRST_SESSION: readonly DemoEvent[] = [
	[760, { event: 'session_start', reason: 'startup' }],
	[750, { event: 'request', auto: false, promptId: 'pedido-1' }],
	...callEvents({
		agentId: 'a1',
		agentType: 'alpha',
		callerId: null,
		promptId: 'pedido-1',
		description: 'Mapear o fluxo de entrada atual',
		startedAgo: 720,
		endedAgo: 612,
		tokens: tokens(5200, 3100, 28400, 1900),
	}),
	...callEvents({
		agentId: 'a2',
		agentType: 'beta',
		callerId: null,
		promptId: 'pedido-1',
		description: 'Montar a tela de confirmação',
		startedAgo: 590,
	}),
	[520, { event: 'turn_stop', tokens: tokens(9400, 4800, 61000, 7200) }],
	[500, { event: 'session_end', reason: 'other' }],
	[420, { event: 'session_start', reason: 'resume' }],
	[400, { event: 'request', auto: false, promptId: 'pedido-2' }],
	...callEvents({
		agentId: 'a3',
		agentType: 'alpha',
		callerId: null,
		promptId: 'pedido-2',
		description: 'Levantar os pontos de validação',
		startedAgo: 380,
		endedAgo: 300,
		tokens: null,
	}),
	...callEvents({
		agentId: 'a4',
		agentType: 'beta',
		callerId: null,
		promptId: 'pedido-2',
		description: 'Criar o ponto de acesso por link',
		startedAgo: 378,
		endedAgo: 270,
		tokens: tokens(8200, 6400, 44000, 3100),
	}),
	...callEvents({
		agentId: 'a5',
		agentType: 'alpha',
		callerId: null,
		promptId: 'pedido-2',
		description: 'Revisar o envio do link',
		startedAgo: 190,
	}),
	...callEvents({
		agentId: 'a6',
		agentType: 'beta',
		callerId: null,
		promptId: 'pedido-2',
		description: 'Ajustar a validação do token',
		startedAgo: 185,
	}),
	...callEvents({
		agentId: 'a7',
		agentType: 'alpha',
		callerId: 'a6',
		promptId: 'pedido-2',
		description: 'Conferir os casos de expiração',
		startedAgo: 100,
		endedAgo: 45,
		tokens: tokens(2100, 900, 12000, 400),
	}),
	[30, { event: 'request', auto: true, promptId: 'aviso-1' }],
	...callEvents({
		agentId: 'a8',
		agentType: 'alpha',
		callerId: null,
		promptId: 'aviso-1',
		description: 'Resumir o resultado em segundo plano',
		startedAgo: 20,
	}),
];

const SECOND_SESSION: readonly DemoEvent[] = [
	[2700, { event: 'session_start', reason: 'startup' }],
	[2690, { event: 'request', auto: false, promptId: 'pedido-1' }],
	...callEvents({
		agentId: 'b1',
		agentType: 'gamma',
		callerId: null,
		promptId: 'pedido-1',
		description: 'Escrever o guia de uso',
		startedAgo: 2640,
		endedAgo: 2400,
		tokens: tokens(3400, 2700, 15000, 800),
	}),
	...callEvents({
		agentId: 'b2',
		agentType: 'beta',
		callerId: null,
		promptId: 'pedido-1',
		description: 'Atualizar os exemplos do guia',
		startedAgo: 1020,
	}),
];

function toEvents(session: string, script: readonly DemoEvent[], now: Date): AgentVisionEvent[] {
	return script.map(([secondsAgo, detail]: DemoEvent, index: number): AgentVisionEvent => ({
		v: CONTRACT_VERSION,
		id: `${session}-${String(index).padStart(3, '0')}`,
		time: new Date(now.getTime() - secondsAgo * 1000).toISOString(),
		source: 'claude-code',
		collector: '0.0.0',
		session,
		...detail,
	}));
}

export function createDemoLiveFeed(clock: Clock): LiveFeed {
	const origin: Date = clock.now();
	const histories: AgentVisionEvent[][] = [
		toEvents('demo-1', FIRST_SESSION, origin),
		toEvents('demo-2', SECOND_SESSION, origin),
	];
	const team: string[] = Object.keys(DEMO_AGENTS);

	function snapshot(): LiveUpdate {
		const sessions: Session[] = histories.flatMap((events: AgentVisionEvent[]): Session[] => {
			const session: Session | null = projectSession(events, clock.now());
			return session ? [session] : [];
		});
		return { status: 'ready', snapshot: { team, sessions } };
	}

	return {
		subscribe(listener: (update: LiveUpdate) => void): () => void {
			listener(snapshot());
			const timer: ReturnType<typeof setInterval> = setInterval(
				(): void => listener(snapshot()),
				REFRESH_MS,
			);
			return (): void => clearInterval(timer);
		},
	};
}
