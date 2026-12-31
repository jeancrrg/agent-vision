import {
	BAYS,
	QUEUE_SPOTS,
	REST_SEATS,
	SEAT_OFFSET,
	VISITOR_SEATS,
	type Point,
	type VisitorChair,
} from './office-plan';

// Every point is the position of the robot's feet. Routes leave out the starting point.

// From the corner of a sprite to its feet.
export const FEET_OFFSET: Point = { x: 11, y: 35 };
// From the feet on a bay seat down to the corridor right below that row.
const BAY_EXIT: number = 34;
const AISLE_X: number = 216;
const REST_CORRIDOR_Y: number = 241;
const REST_LANE_Y: number = 248;
const REST_DOOR_X: number = 343;
const HALL_X: number = 430;
const HALL_END_Y: number = 192;
// Where the robots with no rest place leave and enter the scene.
export const REST_DOOR: Point = { x: REST_DOOR_X, y: REST_LANE_Y };
const QUEUE_Y: number = 181;
const CHAIR_LANE_Y: number = 168;
const WORK_DOOR_X: number = 364;
// Coming from the chairs, the first corridor is walked at 140 to keep the feet off the plant.
const WORK_DOOR_Y: number = 140;
const FIRST_CORRIDOR_Y: number = 141;

// Rest places that cannot be reached straight from the lane, keyed by their index in REST_SEATS.
// Each list goes from the lane to the place.
const REST_DETOURS: Readonly<Record<number, readonly Point[]>> = {
	0: [
		{ x: HALL_X, y: REST_LANE_Y },
		{ x: HALL_X, y: 231 },
	],
	3: [
		{ x: 440, y: REST_LANE_Y },
		{ x: 440, y: 291 },
		{ x: 509, y: 291 },
	],
	5: [
		{ x: 440, y: REST_LANE_Y },
		{ x: 440, y: 310 },
	],
};

function feetOf({ x, y }: Point): Point {
	return { x: x + FEET_OFFSET.x, y: y + FEET_OFFSET.y };
}

function aligned(first: Point, middle: Point, last: Point): boolean {
	return (
		(first.x === middle.x && middle.x === last.x) ||
		(first.y === middle.y && middle.y === last.y)
	);
}

// Drops repeated points and the ones in the middle of a straight line, including turn backs.
function route(from: Point, points: readonly Point[]): Point[] {
	const path: Point[] = [from];
	for (const point of points) {
		let last: Point = path.at(-1) ?? from;
		const before: Point | undefined = path.at(-2);
		if (before && aligned(before, last, point)) {
			path.pop();
			last = before;
		}
		if (last.x !== point.x || last.y !== point.y) path.push(point);
	}
	return path.slice(1);
}

// From the lane to a rest place, both ends included.
function restApproach(seat: number): Point[] {
	const corner: Point | undefined = REST_SEATS[seat];
	if (!corner) return [];
	const place: Point = feetOf(corner);
	const detour: readonly Point[] = REST_DETOURS[seat] ?? [{ x: place.x, y: REST_LANE_Y }];
	return [...detour, place];
}

function bayFeet(bay: number): Point | undefined {
	const corner: Point | undefined = BAYS[bay];
	return corner && feetOf({ x: corner.x + SEAT_OFFSET.x, y: corner.y + SEAT_OFFSET.y });
}

export function restToHall(seat: number): Point[] {
	const [place, ...toLane]: Point[] = restApproach(seat).reverse();
	if (!place) return [];
	return route(place, [...toLane, { x: HALL_X, y: REST_LANE_Y }, { x: HALL_X, y: HALL_END_Y }]);
}

export function toChair(from: Point, chair: VisitorChair): Point[] {
	const target: Point = feetOf(VISITOR_SEATS[chair]);
	return route(from, [{ x: from.x, y: CHAIR_LANE_Y }, { x: target.x, y: CHAIR_LANE_Y }, target]);
}

export function toQueue(from: Point, slot: number): Point[] {
	const target: Point | undefined = QUEUE_SPOTS[slot];
	if (!target) return [];
	return route(from, [{ x: from.x, y: QUEUE_Y }, target]);
}

export function chairToBay(chair: VisitorChair, bay: number): Point[] {
	const start: Point = feetOf(VISITOR_SEATS[chair]);
	const seat: Point | undefined = bayFeet(bay);
	if (!seat) return [];
	const corridor: number = seat.y + BAY_EXIT;
	const firstRow: boolean = corridor === FIRST_CORRIDOR_Y;
	const down: Point[] = firstRow
		? []
		: [
				{ x: AISLE_X, y: WORK_DOOR_Y },
				{ x: AISLE_X, y: corridor },
			];
	return route(start, [
		{ x: start.x, y: CHAIR_LANE_Y },
		{ x: WORK_DOOR_X, y: CHAIR_LANE_Y },
		{ x: WORK_DOOR_X, y: WORK_DOOR_Y },
		...down,
		{ x: seat.x, y: firstRow ? WORK_DOOR_Y : corridor },
		seat,
	]);
}

// With a null seat the robot stops at the rest room door and leaves the scene.
export function bayToRest(bay: number, seat: number | null): Point[] {
	const start: Point | undefined = bayFeet(bay);
	if (!start || (seat !== null && !REST_SEATS[seat])) return [];
	const corridor: number = start.y + BAY_EXIT;
	const across: Point[] =
		corridor === REST_CORRIDOR_Y
			? []
			: [
					{ x: AISLE_X, y: corridor },
					{ x: AISLE_X, y: REST_CORRIDOR_Y },
				];
	return route(start, [
		{ x: start.x, y: corridor },
		...across,
		{ x: REST_DOOR_X, y: REST_CORRIDOR_Y },
		REST_DOOR,
		...(seat === null ? [] : restApproach(seat)),
	]);
}
