import type { RosterEntry, RosterState } from '../../domain/team-roster';

export type Pose = 'seated' | 'standing' | 'off';

export interface Point {
	x: number;
	y: number;
}

export interface Area extends Point {
	width: number;
	height: number;
}

export interface Actor extends Point {
	agentType: string;
	pose: Pose;
	state: RosterState;
	lost: boolean;
	color?: number | undefined;
}

export const MAP_WIDTH: number = 550;
export const MAP_HEIGHT: number = 350;

export const ORCHESTRATOR_SEAT: Point = { x: 427, y: 46 };

const SCALES: readonly number[] = [2, 1.5, 1.25, 1];
const MIN_SCALE: number = 1;

const BAY_COLUMNS: readonly number[] = [14, 120, 226];
const BAY_ROWS: readonly number[] = [46, 146, 246];
const BAYS: readonly Point[] = BAY_ROWS.flatMap((y: number): Point[] =>
	BAY_COLUMNS.map((x: number): Point => ({ x, y })),
);
const SEAT_OFFSET: Point = { x: 36, y: 26 };
const CHAIR_OFFSET: Area = { x: 1, y: 9, width: 21, height: 22 };
const FLOOR_OFFSET: Point = { x: 0, y: 22 };
// Monitor screen of the bay, relative to the seated robot.
const SCREEN_OFFSET: Area = { x: 1, y: -23, width: 22, height: 13 };

const REST_SEATS: readonly Point[] = [
	{ x: 410, y: 196 },
	{ x: 404, y: 262 },
	{ x: 335, y: 248 },
	{ x: 498, y: 249 },
	{ x: 418, y: 235 },
	{ x: 481, y: 275 },
	{ x: 332, y: 222 },
	{ x: 524, y: 209 },
	{ x: 398, y: 288 },
	{ x: 372, y: 240 },
];

const CHARGING_SEATS: readonly (readonly Point[])[] = [
	[{ x: 351, y: 293 }],
	[
		{ x: 340, y: 293 },
		{ x: 362, y: 293 },
	],
];

const poses: Readonly<Record<RosterState, Pose>> = {
	running: 'seated',
	no_signal: 'off',
	done: 'standing',
};

export function fitScale(width: number, height: number): number {
	return (
		SCALES.find(
			(scale: number): boolean => MAP_WIDTH * scale <= width && MAP_HEIGHT * scale <= height,
		) ?? MIN_SCALE
	);
}

export function chairArea({ x, y }: Point): Area {
	return { ...CHAIR_OFFSET, x: x + CHAIR_OFFSET.x, y: y + CHAIR_OFFSET.y };
}

export function floorBesideChair(chair: Area): Point {
	return { x: chair.x + FLOOR_OFFSET.x, y: chair.y + FLOOR_OFFSET.y };
}

export function screenArea({ x, y }: Point): Area {
	return { ...SCREEN_OFFSET, x: x + SCREEN_OFFSET.x, y: y + SCREEN_OFFSET.y };
}

export function bayIndex({ x, y }: Point): number {
	return BAYS.findIndex(
		(bay: Point): boolean => bay.x + SEAT_OFFSET.x === x && bay.y + SEAT_OFFSET.y === y,
	);
}

function bayAssignment(agents: readonly RosterEntry[]): Map<string, Point> {
	const free: Map<number, Point> = new Map<number, Point>(BAYS.entries());
	const assigned: Map<string, Point> = new Map<string, Point>();
	const working: RosterEntry[] = agents.filter(
		({ state }: RosterEntry): boolean => poses[state] === 'seated',
	);
	for (const { agentType } of working) {
		const home: number = agents.findIndex(
			(entry: RosterEntry): boolean => entry.agentType === agentType,
		);
		const bay: Point | undefined = free.get(home);
		if (!bay) continue;
		assigned.set(agentType, bay);
		free.delete(home);
	}
	const spare: Point[] = [...free.values()];
	for (const { agentType } of working) {
		if (assigned.has(agentType)) continue;
		const bay: Point | undefined = spare.shift();
		if (bay) assigned.set(agentType, bay);
	}
	return assigned;
}

export function placeActors(agents: readonly RosterEntry[]): Actor[] {
	const bays: Map<string, Point> = bayAssignment(agents);
	const lost: number = agents.filter(
		({ state }: RosterEntry): boolean => poses[state] === 'off',
	).length;
	const charging: Point[] = [
		...(CHARGING_SEATS[Math.min(lost, CHARGING_SEATS.length) - 1] ?? []),
	];
	const rest: Point[] = [...REST_SEATS];

	function seatOf(agentType: string, pose: Pose): Point | undefined {
		if (pose === 'off') return charging.shift();
		if (pose === 'standing') return rest.shift();
		const bay: Point | undefined = bays.get(agentType);
		return bay && { x: bay.x + SEAT_OFFSET.x, y: bay.y + SEAT_OFFSET.y };
	}

	return agents
		.flatMap(({ agentType, state, lost, color }: RosterEntry): Actor[] => {
			const pose: Pose = poses[state];
			const seat: Point | undefined = seatOf(agentType, pose);
			return seat ? [{ agentType, pose, state, lost, color, ...seat }] : [];
		})
		.sort((first: Actor, second: Actor): number => first.y - second.y);
}
