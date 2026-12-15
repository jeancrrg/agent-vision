export type ArtName =
	| 'board'
	| 'bookshelf'
	| 'chair'
	| 'chargingPad'
	| 'clock'
	| 'cooler'
	| 'counter'
	| 'desk'
	| 'door'
	| 'floorMeeting'
	| 'floorOffice'
	| 'floorWood'
	| 'fridge'
	| 'glassColumn'
	| 'glassRow'
	| 'meetingTable'
	| 'plant'
	| 'printer'
	| 'robotOff'
	| 'rugLounge'
	| 'rugMeeting'
	| 'sofa'
	| 'wall'
	| 'window';

export interface Point {
	x: number;
	y: number;
}

export interface Area extends Point {
	width: number;
	height: number;
}

export interface TiledArea extends Area {
	art: ArtName;
}

export interface Placement extends Point {
	art: ArtName;
}

export interface AgentSpot {
	desk: Point;
	rank: number;
	seat: Point;
	chair: Point;
	rest: Point;
}

export interface OfficeMap {
	width: number;
	height: number;
	walls: Area[];
	tiles: TiledArea[];
	furniture: Placement[];
	orchestrator: Point;
	desks: Point[];
	spots: AgentSpot[];
}

export const MAP_WIDTH: number = 550;
export const MAP_MIN_HEIGHT: number = 350;
export const DESK_SLOT_WIDTH: number = 86;
export const REST_SLOT_WIDTH: number = 57;
export const DESK_COUNT: number = 9;
export const LABEL_STEP: number = 10;

const BORDER: number = 4;
const WALL_HEIGHT: number = 30;
const GLASS_WIDTH: number = 8;
const DESK_COLUMNS: number = 3;
const DESK_ROWS: number = DESK_COUNT / DESK_COLUMNS;
const DESK_TOP: number = 34;
const DESK_ART_HEIGHT: number = 84;
const DESK_GAP: number = 20;
const DESK_MARGIN_X: number = DESK_GAP / 2;
const DESK_STEP_X: number = DESK_SLOT_WIDTH + DESK_GAP;
const DESK_STEP_Y: number = DESK_ART_HEIGHT + DESK_GAP;
const DESK_AREA_BOTTOM: number =
	DESK_TOP + DESK_ROWS * DESK_ART_HEIGHT + (DESK_ROWS - 1) * DESK_GAP + DESK_GAP + BORDER;
const UPPER_CORRIDOR_Y: number = DESK_TOP + DESK_ART_HEIGHT;
const LOWER_CORRIDOR_Y: number = UPPER_CORRIDOR_Y + DESK_STEP_Y;
const SHARE_SHIFTS: readonly number[] = [0, 20, -20];
const PARTITION_X: number =
	BORDER + 2 * DESK_MARGIN_X + DESK_COLUMNS * DESK_SLOT_WIDTH + (DESK_COLUMNS - 1) * DESK_GAP;
const RIGHT_X: number = PARTITION_X + GLASS_WIDTH;
const RIGHT_END: number = MAP_WIDTH - BORDER;
const RIGHT_WIDTH: number = RIGHT_END - RIGHT_X;
const CENTER_X: number = RIGHT_X + RIGHT_WIDTH / 2;
const DIVIDER_HEIGHT: number = 8;
const DIVIDER_Y: number = (WALL_HEIGHT + MAP_MIN_HEIGHT - BORDER - DIVIDER_HEIGHT) / 2;
const DIVIDER_WIDTH: number = 80;
const REST_COLUMNS: number = 3;
const REST_LEFT: number = RIGHT_X + 4;
const REST_TOP: number = 206;
const REST_ROW_HEIGHT: number = 44;
const REST_PAD_EXTENT: number = 32;
const LOUNGE_HEIGHT: number = 62;
const REST_MARGIN_BOTTOM: number = REST_PAD_EXTENT + LOUNGE_HEIGHT + BORDER;

function deskOf(slot: number): Point {
	return {
		x: BORDER + DESK_MARGIN_X + (slot % DESK_COLUMNS) * DESK_STEP_X,
		y: DESK_TOP + Math.floor(slot / DESK_COLUMNS) * DESK_STEP_Y,
	};
}

function shiftOf(rank: number): number {
	const turn: number = rank % SHARE_SHIFTS.length;
	return SHARE_SHIFTS[turn] ?? 0;
}

function spotOf(index: number): AgentSpot {
	const desk: Point = deskOf(index % DESK_COUNT);
	const rank: number = Math.floor(index / DESK_COUNT);
	const shift: number = shiftOf(rank);
	return {
		desk,
		rank,
		seat: { x: desk.x + 39 + shift, y: desk.y + 22 },
		chair: { x: desk.x + 40 + shift, y: desk.y + 36 },
		rest: {
			x: REST_LEFT + (index % REST_COLUMNS) * REST_SLOT_WIDTH + 19,
			y: REST_TOP + Math.floor(index / REST_COLUMNS) * REST_ROW_HEIGHT,
		},
	};
}

function heightFor(agentCount: number): number {
	const restRows: number = Math.ceil(agentCount / REST_COLUMNS);
	return Math.max(
		MAP_MIN_HEIGHT,
		DESK_AREA_BOTTOM,
		REST_TOP + (restRows - 1) * REST_ROW_HEIGHT + REST_MARGIN_BOTTOM,
	);
}

export function officeMap(agentCount: number): OfficeMap {
	const height: number = heightFor(agentCount);
	const floorBottom: number = height - BORDER;

	return {
		width: MAP_WIDTH,
		height,
		walls: [
			{ x: 0, y: WALL_HEIGHT, width: BORDER, height: height - WALL_HEIGHT },
			{ x: MAP_WIDTH - BORDER, y: WALL_HEIGHT, width: BORDER, height: height - WALL_HEIGHT },
			{ x: 0, y: floorBottom, width: MAP_WIDTH, height: BORDER },
		],
		tiles: [
			{ art: 'wall', x: 0, y: 0, width: MAP_WIDTH, height: WALL_HEIGHT },
			{
				art: 'floorOffice',
				x: BORDER,
				y: WALL_HEIGHT,
				width: PARTITION_X - BORDER,
				height: floorBottom - WALL_HEIGHT,
			},
			{
				art: 'floorMeeting',
				x: RIGHT_X,
				y: WALL_HEIGHT,
				width: RIGHT_WIDTH,
				height: DIVIDER_Y - WALL_HEIGHT,
			},
			{
				art: 'floorWood',
				x: RIGHT_X,
				y: DIVIDER_Y,
				width: RIGHT_WIDTH,
				height: floorBottom - DIVIDER_Y,
			},
			{
				art: 'glassColumn',
				x: PARTITION_X,
				y: WALL_HEIGHT,
				width: GLASS_WIDTH,
				height: UPPER_CORRIDOR_Y - WALL_HEIGHT,
			},
			{
				art: 'glassColumn',
				x: PARTITION_X,
				y: UPPER_CORRIDOR_Y + DESK_GAP,
				width: GLASS_WIDTH,
				height: LOWER_CORRIDOR_Y - UPPER_CORRIDOR_Y - DESK_GAP,
			},
			{
				art: 'glassColumn',
				x: PARTITION_X,
				y: LOWER_CORRIDOR_Y + DESK_GAP,
				width: GLASS_WIDTH,
				height: floorBottom - LOWER_CORRIDOR_Y - DESK_GAP,
			},
			{
				art: 'glassRow',
				x: RIGHT_X,
				y: DIVIDER_Y,
				width: DIVIDER_WIDTH,
				height: DIVIDER_HEIGHT,
			},
			{
				art: 'glassRow',
				x: RIGHT_END - DIVIDER_WIDTH,
				y: DIVIDER_Y,
				width: DIVIDER_WIDTH,
				height: DIVIDER_HEIGHT,
			},
		],
		furniture: [
			{ art: 'window', x: 12, y: 4 },
			{ art: 'clock', x: 74, y: 6 },
			{ art: 'window', x: 100, y: 4 },
			{ art: 'window', x: 164, y: 4 },
			{ art: 'window', x: 228, y: 4 },
			{ art: 'door', x: PARTITION_X - 12, y: 2 },
			{ art: 'window', x: RIGHT_X + 4, y: 4 },
			{ art: 'board', x: CENTER_X - 40, y: 2 },
			{ art: 'window', x: RIGHT_END - 56, y: 4 },
			{ art: 'rugMeeting', x: CENTER_X - 74, y: 86 },
			{ art: 'meetingTable', x: CENTER_X - 68, y: 72 },
			{ art: 'chair', x: CENTER_X - 42, y: 124 },
			{ art: 'chair', x: CENTER_X + 24, y: 124 },
			{ art: 'bookshelf', x: RIGHT_END - 24, y: 34 },
			{ art: 'plant', x: RIGHT_END - 22, y: 112 },
			{ art: 'plant', x: RIGHT_END - 22, y: 206 },
			{ art: 'plant', x: RIGHT_END - 22, y: 240 },
			{ art: 'rugLounge', x: RIGHT_X + 4, y: height - 66 },
			{ art: 'sofa', x: RIGHT_X + 21, y: height - 62 },
			{ art: 'fridge', x: RIGHT_X + 122, y: height - 40 },
			{ art: 'cooler', x: RIGHT_X + 152, y: height - 39 },
			{ art: 'printer', x: RIGHT_X + 180, y: height - 39 },
		],
		orchestrator: { x: CENTER_X, y: 90 },
		desks: Array.from({ length: DESK_COUNT }, (_: unknown, slot: number): Point =>
			deskOf(slot),
		),
		spots: Array.from({ length: agentCount }, (_: unknown, index: number): AgentSpot =>
			spotOf(index),
		),
	};
}
