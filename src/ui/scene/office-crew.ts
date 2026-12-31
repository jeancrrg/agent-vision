import { callsByStart, type AgentCall, type Session } from '../../domain/session';
import { teamRoster, type RosterEntry, type RosterState } from '../../domain/team-roster';
import {
	BAYS,
	placeActors,
	QUEUE_SPOTS,
	REST_SEATS,
	SEAT_OFFSET,
	type Actor,
	type Facing,
	type Point,
	type Pose,
	type Spot,
	type VisitorChair,
} from './office-plan';
import {
	bayToRest,
	chairToBay,
	FEET_OFFSET,
	REST_DOOR,
	restToHall,
	toChair,
	toQueue,
} from './office-routes';

export type Stage =
	| 'resting'
	| 'heading'
	| 'queued'
	| 'briefing'
	| 'toBay'
	| 'working'
	| 'returning'
	| 'off'
	| 'out';

export interface Member {
	agentType: string;
	color?: number | undefined;
	state: RosterState;
	lost: boolean;
	stage: Stage;
	// Where the feet are.
	position: Point;
	route: readonly Point[];
	walked: number;
	stopped: number;
	bay: number | null;
	chair: VisitorChair | null;
	// Rest place in use or, while away, the last one used.
	seat: number | null;
	recalled: boolean;
}

export interface Crew {
	sessionId: string;
	members: readonly Member[];
	// Robots that left for the orchestrator and have no chair yet, first come first.
	queue: readonly string[];
	// Robots with a call in progress waiting for a free bay.
	standby: readonly string[];
	seen: ReadonlySet<string>;
}

interface Draft {
	sessionId: string;
	members: Member[];
	queue: string[];
	standby: string[];
	seen: ReadonlySet<string>;
}

const BRIEFING_MS: number = 2000;
const MIN_WORK_MS: number = 3000;
const PIXELS_PER_MS: number = 80 / 1000;
const STEP_MS: number = 150;
const EPSILON: number = 1e-6;

const CHAIRS: readonly VisitorChair[] = [0, 1];
const DOOR_TO_HALL: readonly Point[] = [
	{ x: 430, y: 248 },
	{ x: 430, y: 192 },
];
const CHARGING_PLACES: number = 2;

function feetOf({ x, y }: Point): Point {
	return { x: x + FEET_OFFSET.x, y: y + FEET_OFFSET.y };
}

function bayPosition(bay: number): Point {
	const corner: Point = BAYS[bay] ?? REST_DOOR;
	return feetOf({ x: corner.x + SEAT_OFFSET.x, y: corner.y + SEAT_OFFSET.y });
}

function restPosition(seat: number): Point {
	return feetOf(REST_SEATS[seat] ?? REST_DOOR);
}

function newcomer({ agentType, state, lost }: RosterEntry): Member {
	return {
		agentType,
		state,
		lost,
		stage: 'out',
		position: REST_DOOR,
		route: [],
		walked: 0,
		stopped: 0,
		bay: null,
		chair: null,
		seat: null,
		recalled: false,
	};
}

function draftOf({ sessionId, members, queue, standby, seen }: Crew): Draft {
	return {
		sessionId,
		members: members.map((member: Member): Member => ({ ...member })),
		queue: [...queue],
		standby: [...standby],
		seen,
	};
}

function memberOf(draft: Draft, agentType: string): Member | undefined {
	return draft.members.find((member: Member): boolean => member.agentType === agentType);
}

function without(list: readonly string[], agentType: string): string[] {
	return list.filter((item: string): boolean => item !== agentType);
}

function update(member: Member, change: Partial<Member>): void {
	Object.assign(member, change);
}

function holdsSeat({ stage, walked }: Member): boolean {
	return stage === 'resting' || stage === 'returning' || (stage === 'heading' && walked === 0);
}

function freeSeat(draft: Draft, member: Member): number | null {
	const taken: Set<number | null> = new Set<number | null>(
		draft.members
			.filter((other: Member): boolean => other !== member && holdsSeat(other))
			.map(({ seat }: Member): number | null => seat),
	);
	if (member.seat !== null && !taken.has(member.seat)) return member.seat;
	const seat: number = REST_SEATS.findIndex(
		(_: Point, index: number): boolean => !taken.has(index),
	);
	return seat < 0 ? null : seat;
}

// The bay of the agent's place in the team, or else the first free one.
function freeBay(draft: Draft, member: Member): number | null {
	const taken: Set<number | null> = new Set<number | null>(
		draft.members.map(({ bay }: Member): number | null => bay),
	);
	const home: number = draft.members.indexOf(member);
	if (home < BAYS.length && !taken.has(home)) return home;
	const bay: number = BAYS.findIndex((_: Point, index: number): boolean => !taken.has(index));
	return bay < 0 ? null : bay;
}

// Puts the robot in the rest room without walking.
function rest(draft: Draft, member: Member): void {
	const seat: number | null = freeSeat(draft, member);
	update(member, { route: [], bay: null, chair: null });
	if (seat === null) {
		member.stage = 'out';
		return;
	}
	update(member, { stage: 'resting', seat, position: restPosition(seat) });
}

// Puts a robot that has no new call where it belongs, without walking.
function place(draft: Draft, member: Member): void {
	const bay: number | null = member.state === 'running' ? freeBay(draft, member) : null;
	if (bay !== null) {
		update(member, {
			stage: 'working',
			bay,
			position: bayPosition(bay),
			stopped: MIN_WORK_MS,
		});
		return;
	}
	if (member.state !== 'running') {
		rest(draft, member);
		return;
	}
	// With no bay, only a robot that was already in the room stays on screen while it waits.
	if (member.stage === 'off') rest(draft, member);
	draft.standby.push(member.agentType);
}

function depart(draft: Draft, member: Member, bay: number): void {
	const seat: number | null = member.stage === 'resting' ? member.seat : freeSeat(draft, member);
	update(member, {
		stage: 'heading',
		bay,
		seat,
		position: seat === null ? REST_DOOR : restPosition(seat),
		route: seat === null ? DOOR_TO_HALL : restToHall(seat),
		walked: 0,
		recalled: false,
	});
	draft.standby = without(draft.standby, member.agentType);
	draft.queue.push(member.agentType);
}

// Sends the robot on its way, or leaves it waiting for a bay while the call is in progress.
function summon(draft: Draft, member: Member): boolean {
	const bay: number | null = freeBay(draft, member);
	if (bay !== null) {
		depart(draft, member, bay);
		return true;
	}
	if (member.state === 'running' && !draft.standby.includes(member.agentType)) {
		draft.standby.push(member.agentType);
	}
	return false;
}

function switchOff(draft: Draft, member: Member, spot: Actor | undefined): void {
	update(member, {
		stage: 'off',
		route: [],
		bay: null,
		chair: null,
		recalled: false,
		position: spot ? feetOf(spot) : member.position,
	});
	draft.queue = without(draft.queue, member.agentType);
	draft.standby = without(draft.standby, member.agentType);
}

function leaveBay(draft: Draft, member: Member, bay: number): void {
	const seat: number | null = freeSeat(draft, member);
	update(member, {
		stage: 'returning',
		bay: null,
		seat,
		route: bayToRest(bay, seat),
		walked: 0,
	});
}

// Moves a robot to its next stage when the current one is over.
function proceed(draft: Draft, member: Member): void {
	const { stage, route, chair, bay, stopped, state }: Member = member;
	if (stage === 'briefing') {
		if (stopped < BRIEFING_MS || chair === null || bay === null) return;
		update(member, { stage: 'toBay', chair: null, route: chairToBay(chair, bay) });
		return;
	}
	if (stage === 'working') {
		if (state !== 'running' && stopped >= MIN_WORK_MS && bay !== null) {
			leaveBay(draft, member, bay);
		}
		return;
	}
	if (route.length > 0) return;
	if (stage === 'heading') {
		if (chair === null) {
			member.stage = 'queued';
			return;
		}
		const ahead: Point[] = toChair(member.position, chair);
		if (ahead.length > 0) member.route = ahead;
		else update(member, { stage: 'briefing', stopped: 0 });
		return;
	}
	if (stage === 'toBay') update(member, { stage: 'working', stopped: 0 });
	if (stage === 'returning') member.stage = member.seat === null ? 'out' : 'resting';
}

function serveStandby(draft: Draft): void {
	for (const agentType of [...draft.standby]) {
		const member: Member | undefined = memberOf(draft, agentType);
		if (!member) continue;
		const bay: number | null = freeBay(draft, member);
		if (bay !== null) depart(draft, member, bay);
	}
}

// Gives each free chair, left one first, to whoever is at the front of the queue.
function serveChairs(draft: Draft): void {
	for (const chair of CHAIRS) {
		if (draft.members.some((member: Member): boolean => member.chair === chair)) continue;
		const agentType: string | undefined = draft.queue.shift();
		const member: Member | undefined =
			agentType === undefined ? undefined : memberOf(draft, agentType);
		if (!member) continue;
		member.chair = chair;
		// Still in the rest room: the way to the chair starts when it gets to the hall.
		if (member.stage !== 'queued') continue;
		update(member, { stage: 'heading', route: toChair(member.position, chair) });
	}
}

function lineUp(draft: Draft): void {
	draft.queue.forEach((agentType: string, slot: number): void => {
		const member: Member | undefined = memberOf(draft, agentType);
		const spot: Point | undefined = QUEUE_SPOTS[slot];
		if (member?.stage !== 'queued' || !spot) return;
		const target: Point = member.route.at(-1) ?? member.position;
		if (target.x !== spot.x || target.y !== spot.y) {
			member.route = toQueue(member.position, slot);
		}
	});
}

// Applies everything that happens with no time passing.
function settle(draft: Draft): Draft {
	const arrived: Member[] = [];
	for (const member of draft.members) {
		const back: boolean = member.stage === 'returning' && member.route.length === 0;
		proceed(draft, member);
		if (back && member.recalled) arrived.push(member);
	}
	serveStandby(draft);
	for (const member of arrived) {
		member.recalled = false;
		summon(draft, member);
	}
	serveChairs(draft);
	lineUp(draft);
	return draft;
}

function emptyCrew(sessionId: string, seen: ReadonlySet<string>): Crew {
	return { sessionId, members: [], queue: [], standby: [], seen };
}

export function syncCrew(crew: Crew, session: Session): Crew {
	if (session.id !== crew.sessionId) return openCrew(session);
	const seen: Set<string> = new Set<string>([
		...crew.seen,
		...session.calls.map(({ id }: AgentCall): string => id),
	]);
	if (session.status !== 'active') return emptyCrew(session.id, seen);

	const roster: RosterEntry[] = teamRoster(session).agents;
	// A finished call can run again under the same id, so it counts as a new one.
	const reopened: Set<string> = new Set<string>(
		crew.members
			.filter(
				({ agentType, state }: Member): boolean =>
					state === 'done' &&
					roster.some(
						(entry: RosterEntry): boolean =>
							entry.agentType === agentType && entry.state === 'running',
					),
			)
			.map(({ agentType }: Member): string => agentType),
	);
	// In the order the calls started.
	const called: Set<string> = new Set<string>(
		callsByStart(session.calls)
			.filter(
				({ id, agentType, status }: AgentCall): boolean =>
					!crew.seen.has(id) || (status === 'running' && reopened.has(agentType)),
			)
			.map(({ agentType }: AgentCall): string => agentType),
	);
	const spots: Actor[] = placeActors(roster);
	const draft: Draft = { ...draftOf(crew), seen };
	draft.members = roster.map((entry: RosterEntry): Member => {
		const { agentType, state, lost, color }: RosterEntry = entry;
		return { ...(memberOf(draft, agentType) ?? newcomer(entry)), state, lost, color };
	});
	const known = (agentType: string): boolean => memberOf(draft, agentType) !== undefined;
	draft.queue = draft.queue.filter(known);
	draft.standby = draft.standby.filter(known);

	for (const member of draft.members) {
		if (member.state !== 'no_signal') continue;
		const spot: Actor | undefined = spots.find(
			(actor: Actor): boolean => actor.agentType === member.agentType,
		);
		switchOff(draft, member, spot);
	}
	// The call ended before a bay was free: there is nothing left to walk for.
	for (const member of draft.members) {
		if (member.state === 'running' || !draft.standby.includes(member.agentType)) continue;
		draft.standby = without(draft.standby, member.agentType);
		if (member.stage === 'out') rest(draft, member);
	}
	const before: Set<string> = new Set<string>(
		crew.members.map(({ agentType }: Member): string => agentType),
	);
	for (const member of draft.members) {
		const { agentType, state, stage }: Member = member;
		if (state === 'no_signal' || called.has(agentType)) continue;
		if (stage === 'off' || !before.has(agentType)) place(draft, member);
	}
	serveStandby(draft);
	for (const agentType of called) {
		const member: Member | undefined = memberOf(draft, agentType);
		if (!member || member.state === 'no_signal') continue;
		if (member.stage === 'returning') member.recalled = true;
		if (!['resting', 'off', 'out'].includes(member.stage)) continue;
		if (draft.standby.includes(agentType) || summon(draft, member)) continue;
		const unseen: boolean = member.stage === 'out' && member.state !== 'running';
		if (member.stage === 'off' || unseen) rest(draft, member);
	}
	return settle(draft);
}

// The team already in place, with no one walking.
export function openCrew(session: Session): Crew {
	const seen: Set<string> = new Set<string>(session.calls.map(({ id }: AgentCall): string => id));
	return syncCrew(emptyCrew(session.id, seen), session);
}

function distance(from: Point, to: Point): number {
	return Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
}

function timeToEvent({ stage, position, route, stopped }: Member): number {
	if (route.length > 0) {
		let length: number = 0;
		let last: Point = position;
		for (const point of route) {
			length += distance(last, point);
			last = point;
		}
		return length / PIXELS_PER_MS;
	}
	if (stage === 'briefing') return BRIEFING_MS - stopped;
	if (stage === 'working' && stopped < MIN_WORK_MS) return MIN_WORK_MS - stopped;
	return Infinity;
}

function walk(member: Member, pixels: number): void {
	const route: Point[] = [...member.route];
	let { x, y }: Point = member.position;
	let left: number = pixels;
	let next: Point | undefined = route[0];
	while (next && left > 0) {
		const length: number = distance({ x, y }, next);
		if (left >= length - EPSILON) {
			({ x, y } = next);
			left -= length;
			route.shift();
			next = route[0];
		} else {
			x += Math.sign(next.x - x) * left;
			y += Math.sign(next.y - y) * left;
			left = 0;
		}
	}
	update(member, { position: { x, y }, route, walked: member.walked + pixels });
}

export function crewMoving({ members }: Crew): boolean {
	return members.some((member: Member): boolean => timeToEvent(member) < Infinity);
}

export function advanceCrew(crew: Crew, elapsedMs: number): Crew {
	if (elapsedMs <= 0 || !crewMoving(crew)) return crew;
	const draft: Draft = draftOf(crew);
	let left: number = elapsedMs;
	// One event at a time, so the result does not depend on how the time is sliced.
	while (left > 0 && crewMoving(draft)) {
		const step: number = Math.min(left, ...draft.members.map(timeToEvent));
		for (const member of draft.members) {
			if (member.route.length > 0) walk(member, step * PIXELS_PER_MS);
			else member.stopped += step;
		}
		settle(draft);
		left -= step;
	}
	return draft;
}

function facingTo(from: Point, to: Point): Facing {
	if (to.x !== from.x) return to.x > from.x ? 'right' : 'left';
	return to.y > from.y ? 'down' : 'up';
}

function poseOf(stage: Stage): Pose {
	if (stage === 'off') return 'off';
	return stage === 'briefing' || stage === 'working' ? 'seated' : 'standing';
}

function spotOf({ stage, route }: Member): Spot {
	if (route.length > 0) return 'walking';
	if (stage === 'working') return 'bay';
	if (stage === 'briefing') return 'visitor';
	if (stage === 'queued') return 'queue';
	return stage === 'off' ? 'charging' : 'rest';
}

function actorOf(member: Member): Actor {
	const { agentType, stage, position, route, walked, state, lost, color }: Member = member;
	const actor: Actor = {
		agentType,
		pose: poseOf(stage),
		spot: spotOf(member),
		state,
		lost,
		color,
		x: Math.round(position.x) - FEET_OFFSET.x,
		y: Math.round(position.y) - FEET_OFFSET.y,
	};
	const next: Point | undefined = route[0];
	// Standing in the queue the robot turns its back, to face the orchestrator.
	if (!next && actor.spot === 'queue') return { ...actor, walk: { facing: 'up', step: 0 } };
	if (!next) return actor;
	const step: 0 | 1 = Math.floor(walked / (STEP_MS * PIXELS_PER_MS)) % 2 === 0 ? 0 : 1;
	return { ...actor, walk: { facing: facingTo(position, next), step } };
}

export function crewActors({ members }: Crew): Actor[] {
	const hidden: Set<Member> = new Set<Member>(
		members.filter(({ stage }: Member): boolean => stage === 'off').slice(CHARGING_PLACES),
	);
	return members
		.filter((member: Member): boolean => member.stage !== 'out' && !hidden.has(member))
		.map(actorOf)
		.sort((first: Actor, second: Actor): number => first.y - second.y);
}
