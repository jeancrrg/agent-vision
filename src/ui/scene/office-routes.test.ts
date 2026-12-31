import { describe, expect, it } from 'vitest';
import scene from '../assets/pixel/cena-dia.svg?raw';
import movedFurniture from './moved-furniture.svg?raw';
import type { Point, VisitorChair } from './office-plan';
import { bayToRest, chairToBay, restToHall, toChair, toQueue } from './office-routes';

// What the art paints where a robot may stand. Any other color is furniture, wall or partition.
const FLOOR_COLORS: ReadonlySet<string> = new Set<string>([
	// Corridors.
	'#B6C0D0',
	// Bay carpet and its specks.
	'#96A3BB',
	'#A2AFC5',
	'#8895AE',
	// Meeting room carpet and rug.
	'#7E96A7',
	'#8BA3B3',
	'#5E7C95',
	'#728FA6',
]);

// Rest room boards. Furniture elsewhere reuses these colors, so they only count inside the room.
const WOOD_COLORS: ReadonlySet<string> = new Set<string>([
	'#BD8F62',
	'#D1A77A',
	'#9A7148',
	'#C79A6E',
]);
// Its corner, with the doorway on the left.
const REST_ROOM: Point = { x: 326, y: 188 };

// The nine cubicles of the art. Their carpet is floor, but only for the owner.
const CUBICLES: readonly Point[] = [46, 146, 246].flatMap((y: number): Point[] =>
	[14, 120, 226].map((x: number): Point => ({ x, y })),
);
const CUBICLE_WIDTH: number = 86;
const CUBICLE_HEIGHT: number = 84;

// Where the robot's feet are when it stands or sits at each place.
const HALL: Point = { x: 430, y: 192 };
const DOOR: Point = { x: 343, y: 248 };
const REST_FEET: readonly Point[] = [
	{ x: 421, y: 231 },
	{ x: 415, y: 297 },
	{ x: 346, y: 283 },
	{ x: 509, y: 284 },
	{ x: 429, y: 270 },
	{ x: 492, y: 310 },
	{ x: 343, y: 257 },
	{ x: 535, y: 244 },
	{ x: 409, y: 323 },
	{ x: 383, y: 275 },
];
const CHAIR_FEET: readonly [Point, Point] = [
	{ x: 397, y: 150 },
	{ x: 461, y: 150 },
];
const QUEUE_FEET: readonly Point[] = [366, 390, 414, 438, 462, 486, 510].map(
	(x: number): Point => ({ x, y: 181 }),
);
const BAY_FEET: readonly Point[] = CUBICLES.map(({ x, y }: Point): Point => ({
	x: x + 47,
	y: y + 61,
}));

const CHAIRS: readonly VisitorChair[] = [0, 1];
const SEATS: readonly number[] = REST_FEET.map((_: Point, index: number): number => index);
const BAYS: readonly number[] = CUBICLES.map((_: Point, index: number): number => index);
const SLOTS: readonly number[] = QUEUE_FEET.map((_: Point, index: number): number => index);

function paint(): string[][] {
	const map: string[][] = Array.from({ length: 350 }, (): string[] =>
		Array.from({ length: 550 }, (): string => ''),
	);
	for (const art of [scene, movedFurniture]) {
		for (const [, fill, data] of art.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)) {
			for (const found of (data ?? '').matchAll(/M(\d+) (\d+)h(\d+)v(\d+)/g)) {
				const [x = 0, y = 0, width = 0, height = 0] = found.slice(1).map(Number);
				for (let row: number = y; row < y + height; row += 1) {
					map[row]?.fill((fill ?? '').toUpperCase(), x, x + width);
				}
			}
		}
	}
	return map;
}

const art: string[][] = paint();

function cubicleAt(x: number, y: number): number {
	return CUBICLES.findIndex(
		(cubicle: Point): boolean =>
			x >= cubicle.x &&
			x < cubicle.x + CUBICLE_WIDTH &&
			y >= cubicle.y &&
			y < cubicle.y + CUBICLE_HEIGHT,
	);
}

// Every obstacle under the 12 x 4 feet area, px by px along the whole route.
function trespasses(from: Point, route: readonly Point[], ownBay: number | null = null): string[] {
	const found: Set<string> = new Set<string>();
	let last: Point = from;
	for (const next of route) {
		const length: number = Math.abs(next.x - last.x) + Math.abs(next.y - last.y);
		for (let step: number = 0; step <= length; step += 1) {
			const x: number = Math.round(last.x + Math.sign(next.x - last.x) * step);
			const y: number = Math.round(last.y + Math.sign(next.y - last.y) * step);
			for (let row: number = y - 4; row < y; row += 1) {
				for (let column: number = x - 6; column < x + 6; column += 1) {
					const color: string = art[row]?.[column] ?? 'outside';
					const cubicle: number = cubicleAt(column, row);
					const boards: boolean =
						WOOD_COLORS.has(color) && column >= REST_ROOM.x && row >= REST_ROOM.y;
					if (!FLOOR_COLORS.has(color) && !boards) {
						found.add(`${color} at ${column},${row}`);
					}
					if (cubicle >= 0 && cubicle !== ownBay) {
						found.add(`bay ${cubicle} at ${column},${row}`);
					}
				}
			}
		}
		last = next;
	}
	return [...found].slice(0, 5);
}

function slanted(from: Point, route: readonly Point[]): Point[] {
	return route.filter((point: Point, index: number): boolean => {
		const last: Point = route[index - 1] ?? from;
		return point.x !== last.x && point.y !== last.y;
	});
}

function expectClear(
	from: Point | undefined,
	route: readonly Point[],
	to: Point | undefined,
	ownBay: number | null = null,
): void {
	if (!from) throw new Error('unknown starting place');
	expect(route.at(-1) ?? from).toEqual(to);
	expect(slanted(from, route)).toEqual([]);
	expect(trespasses(from, route, ownBay)).toEqual([]);
}

describe('the obstacles read from the art', () => {
	it.each<[string, Point, Point]>([
		['the orchestrator desk', { x: 430, y: 168 }, { x: 430, y: 90 }],
		['the plant of the meeting room', { x: 346, y: 181 }, { x: 346, y: 141 }],
		['another bay', { x: 61, y: 141 }, { x: 61, y: 100 }],
		['the wall of the rest room', { x: 343, y: 283 }, { x: 318, y: 283 }],
	])('should be hit when a path crosses %s', (_case: string, from: Point, to: Point) => {
		expect(trespasses(from, [to])).not.toEqual([]);
	});
});

describe('restToHall', () => {
	it.each(SEATS)(
		'should reach the meeting room on clear floor when leaving place %i',
		(seat: number) => {
			expectClear(REST_FEET[seat], restToHall(seat), HALL);
		},
	);

	it.each([-1, 10])('should return no route when the place is %i', (seat: number) => {
		expect(restToHall(seat)).toEqual([]);
	});
});

describe('toChair', () => {
	it.each(CHAIRS)(
		'should reach chair %i on clear floor when coming from the hall or the queue',
		(chair: VisitorChair) => {
			for (const from of [HALL, ...QUEUE_FEET]) {
				expectClear(from, toChair(from, chair), CHAIR_FEET[chair]);
			}
		},
	);

	it.each(CHAIRS)(
		'should reach chair %i on clear floor when called while the robot is still lining up',
		(chair: VisitorChair) => {
			const onTheLine: Point[] = Array.from(
				{ length: 510 - 366 + 1 },
				(_: unknown, index: number): Point => ({ x: 366 + index, y: 181 }),
			);
			const onTheWayDown: Point[] = Array.from(
				{ length: 192 - 181 + 1 },
				(_: unknown, index: number): Point => ({ x: 430, y: 181 + index }),
			);

			for (const from of [...onTheLine, ...onTheWayDown]) {
				expectClear(from, toChair(from, chair), CHAIR_FEET[chair]);
			}
		},
	);
});

describe('toQueue', () => {
	it.each(SLOTS)(
		'should reach place %i on clear floor when coming from the hall',
		(slot: number) => {
			expectClear(HALL, toQueue(HALL, slot), QUEUE_FEET[slot]);
		},
	);

	it.each(SLOTS.slice(1))(
		'should move up on clear floor when leaving place %i for the one ahead',
		(slot: number) => {
			const from: Point | undefined = QUEUE_FEET[slot];
			if (!from) throw new Error('unknown place');

			expectClear(from, toQueue(from, slot - 1), QUEUE_FEET[slot - 1]);
		},
	);

	it.each([-1, 7])('should return no route when the place is %i', (slot: number) => {
		expect(toQueue(HALL, slot)).toEqual([]);
	});
});

describe('chairToBay', () => {
	it.each(BAYS)('should reach bay %i on clear floor when leaving either chair', (bay: number) => {
		for (const chair of CHAIRS) {
			expectClear(CHAIR_FEET[chair], chairToBay(chair, bay), BAY_FEET[bay], bay);
		}
	});

	it.each([-1, 9])('should return no route when the bay is %i', (bay: number) => {
		expect(chairToBay(0, bay)).toEqual([]);
	});
});

describe('bayToRest', () => {
	it.each(BAYS)(
		'should reach every rest place on clear floor when leaving bay %i',
		(bay: number) => {
			for (const seat of SEATS) {
				expectClear(BAY_FEET[bay], bayToRest(bay, seat), REST_FEET[seat], bay);
			}
		},
	);

	it.each(BAYS)(
		'should stop at the rest room door when leaving bay %i with no place',
		(bay: number) => {
			expectClear(BAY_FEET[bay], bayToRest(bay, null), DOOR, bay);
		},
	);

	it.each([-1, 9])('should return no route when the bay is %i', (bay: number) => {
		expect(bayToRest(bay, 0)).toEqual([]);
	});

	it.each([-1, 10])('should return no route when the place is %i', (seat: number) => {
		expect(bayToRest(0, seat)).toEqual([]);
	});
});
