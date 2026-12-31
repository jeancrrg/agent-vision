import type { Session } from '../../domain/session';
import { teamRoster, type RosterEntry } from '../../domain/team-roster';
import { advanceCrew, crewActors, crewMoving, openCrew, syncCrew, type Crew } from './office-crew';
import { placeActors, type Actor } from './office-plan';

export interface CrewStage {
	show: (session: Session | null) => void;
	// For reduced motion: the robots jump straight to their places.
	setStill: (still: boolean) => void;
	subscribe: (listener: () => void) => () => void;
	actors: () => readonly Actor[];
	outOfScene: () => number;
}

interface Picture {
	actors: readonly Actor[];
	outOfScene: number;
}

// A longer gap between frames, as in a hidden tab, does not move the robots any further.
const MAX_FRAME_MS: number = 100;

function sameActor(first: Actor, second: Actor | undefined): boolean {
	return (
		first.agentType === second?.agentType &&
		first.pose === second.pose &&
		first.spot === second.spot &&
		first.state === second.state &&
		first.lost === second.lost &&
		first.color === second.color &&
		first.x === second.x &&
		first.y === second.y &&
		first.walk?.facing === second.walk?.facing &&
		first.walk?.step === second.walk?.step
	);
}

function sameActors(first: readonly Actor[], second: readonly Actor[]): boolean {
	return (
		first.length === second.length &&
		first.every((actor: Actor, index: number): boolean => sameActor(actor, second[index]))
	);
}

function stillPicture(session: Session | null, onScreen: ReadonlySet<string>): Picture {
	const agents: RosterEntry[] = session?.status === 'active' ? teamRoster(session).agents : [];
	const actors: Actor[] = placeActors(agents, onScreen);
	return { actors, outOfScene: agents.length - actors.length };
}

function crewPicture(crew: Crew | null): Picture {
	const actors: Actor[] = crew ? crewActors(crew) : [];
	return { actors, outOfScene: (crew?.members.length ?? 0) - actors.length };
}

export function createCrewStage(): CrewStage {
	let shown: Session | null = null;
	let crew: Crew | null = null;
	let still: boolean = false;
	let picture: Picture = { actors: [], outOfScene: 0 };
	// Who is on screen: with reduced motion too, they do not leave it to wait for a bay.
	let onScreen: ReadonlySet<string> = new Set<string>();
	let frame: number | null = null;
	let lastTime: number | null = null;
	const listeners: Set<() => void> = new Set<() => void>();

	function publish(): void {
		const next: Picture = still ? stillPicture(shown, onScreen) : crewPicture(crew);
		onScreen = new Set<string>(next.actors.map(({ agentType }: Actor): string => agentType));
		const unmoved: boolean = sameActors(picture.actors, next.actors);
		if (unmoved && picture.outOfScene === next.outOfScene) return;
		picture = { actors: unmoved ? picture.actors : next.actors, outOfScene: next.outOfScene };
		for (const listener of listeners) listener();
	}

	// Frames are only asked for while there is someone watching and something to move.
	function run(): void {
		if (listeners.size > 0 && crew && crewMoving(crew)) {
			frame ??= requestAnimationFrame(tick);
			return;
		}
		if (frame !== null) cancelAnimationFrame(frame);
		frame = null;
		lastTime = null;
	}

	function tick(time: number): void {
		frame = null;
		if (!crew) return;
		const elapsed: number = lastTime === null ? 0 : Math.min(time - lastTime, MAX_FRAME_MS);
		lastTime = time;
		crew = advanceCrew(crew, elapsed);
		publish();
		run();
	}

	function refresh(): void {
		publish();
		run();
	}

	return {
		show: (session: Session | null): void => {
			// Nothing of the previous session carries over.
			if (session?.id !== shown?.id) onScreen = new Set<string>();
			shown = session;
			if (!session || still) crew = null;
			else crew = crew ? syncCrew(crew, session) : openCrew(session);
			refresh();
		},
		setStill: (next: boolean): void => {
			if (next === still) return;
			still = next;
			crew = still || !shown ? null : openCrew(shown);
			refresh();
		},
		subscribe: (listener: () => void): (() => void) => {
			listeners.add(listener);
			run();
			return (): void => {
				listeners.delete(listener);
				run();
			};
		},
		actors: (): readonly Actor[] => picture.actors,
		outOfScene: (): number => picture.outOfScene,
	};
}
