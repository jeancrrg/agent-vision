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
	spots: AgentSpot[];
}

export const MAP_WIDTH: number = 360;
export const MAP_MIN_HEIGHT: number = 288;
export const DESK_SLOT_WIDTH: number = 86;
export const REST_SLOT_WIDTH: number = 57;

const BORDER: number = 4;
const WALL_HEIGHT: number = 30;
const PARTITION_X: number = 176;
const RIGHT_X: number = 184;
const RIGHT_WIDTH: number = 172;
const DIVIDER_Y: number = 152;
const DIVIDER_HEIGHT: number = 8;
const DIVIDER_WIDTH: number = 52;
const DESK_COLUMNS: number = 2;
const DESK_HEIGHT: number = 84;
const DESK_TOP: number = 34;
const REST_COLUMNS: number = 3;
const REST_TOP: number = 176;
const REST_ROW_HEIGHT: number = 44;
const REST_MARGIN_BOTTOM: number = 74;

function spotOf(index: number): AgentSpot {
	const desk: Point = {
		x: BORDER + (index % DESK_COLUMNS) * DESK_SLOT_WIDTH,
		y: DESK_TOP + Math.floor(index / DESK_COLUMNS) * DESK_HEIGHT,
	};
	return {
		desk,
		seat: { x: desk.x + 39, y: desk.y + 22 },
		chair: { x: desk.x + 40, y: desk.y + 36 },
		rest: {
			x: RIGHT_X + (index % REST_COLUMNS) * REST_SLOT_WIDTH + 19,
			y: REST_TOP + Math.floor(index / REST_COLUMNS) * REST_ROW_HEIGHT,
		},
	};
}

function heightFor(agentCount: number): number {
	const deskRows: number = Math.ceil(agentCount / DESK_COLUMNS);
	const restRows: number = Math.ceil(agentCount / REST_COLUMNS);
	return Math.max(
		MAP_MIN_HEIGHT,
		DESK_TOP + BORDER + deskRows * DESK_HEIGHT,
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
				width: RIGHT_X - PARTITION_X,
				height: floorBottom - WALL_HEIGHT,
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
				x: RIGHT_X + RIGHT_WIDTH - DIVIDER_WIDTH,
				y: DIVIDER_Y,
				width: DIVIDER_WIDTH,
				height: DIVIDER_HEIGHT,
			},
		],
		furniture: [
			{ art: 'window', x: 12, y: 4 },
			{ art: 'clock', x: 74, y: 6 },
			{ art: 'window', x: 100, y: 4 },
			{ art: 'door', x: 164, y: 2 },
			{ art: 'board', x: 200, y: 2 },
			{ art: 'window', x: 296, y: 4 },
			{ art: 'rugMeeting', x: 186, y: 86 },
			{ art: 'meetingTable', x: 188, y: 72 },
			{ art: 'chair', x: 214, y: 124 },
			{ art: 'chair', x: 280, y: 124 },
			{ art: 'bookshelf', x: 332, y: 34 },
			{ art: 'plant', x: 334, y: 112 },
			{ art: 'rugLounge', x: 214, y: 180 },
			{ art: 'sofa', x: 231, y: 184 },
			{ art: 'printer', x: 148, y: height - 39 },
			{ art: 'counter', x: 188, y: height - 44 },
			{ art: 'fridge', x: 290, y: height - 40 },
			{ art: 'cooler', x: 320, y: height - 39 },
			{ art: 'plant', x: 338, y: height - 29 },
		],
		orchestrator: { x: 256, y: 90 },
		spots: Array.from({ length: agentCount }, (_: unknown, index: number): AgentSpot =>
			spotOf(index),
		),
	};
}
