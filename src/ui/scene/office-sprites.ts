import { agentLook, type AgentLook } from '../../domain/agent-look';
import scene from '../assets/pixel/cena-dia.svg?raw';
import walkSheet from '../assets/pixel/robo-andando.svg?raw';
import poseSheet from '../assets/pixel/robo-poses.svg?raw';
import variationSheet from '../assets/pixel/robo-variacoes.svg?raw';
import { spriteStyle } from '../assets/robot-sprite';
import { variantOf } from '../kit/agent-avatar/agent-avatar';
import { dark } from '../tokens/tokens';
import movedFurniture from './moved-furniture.svg?raw';
import {
	MAP_HEIGHT,
	MAP_WIDTH,
	type Actor,
	type Area,
	type Facing,
	type Pose,
} from './office-plan';
import orchestratorArt from './orchestrator.svg?raw';
import chairArt from './seated-chair.svg?raw';

interface Layer {
	fill: string;
	rects: Area[];
}

interface Look {
	base: string;
	variant: number;
}

type Paint = (context: CanvasRenderingContext2D, fill: string) => void;

type Walk = NonNullable<Actor['walk']>;

export interface OfficeSprites {
	scene: HTMLCanvasElement;
	orchestrator: HTMLCanvasElement;
	chair: HTMLCanvasElement;
	robot: (agentType: string, pose: Pose, color?: number, walk?: Walk) => HTMLCanvasElement;
}

const ROBOT_WIDTH: number = 20;
const ROBOT_HEIGHT: number = 32;
const SEATED_HEIGHT: number = 24;
const FRAME_STRIDE: number = 24;
const FRAME_INSET: number = 2;
const ANTENNA_HEIGHT: number = 4;
const BACK_FRAME: number = 4;
const OFF_FRAME: number = 6;
const POSE_TOP: number = 2;
const SHADOW_ALPHA: number = 0.21;
const COLUMN_SEAMS: readonly number[] = [4, 15];
const ROW_SEAMS: readonly number[] = [2, 6, 19, 22];
const ANTENNA_NUDGE: number = 1;
// The body is one pixel higher on the step frame, and so are its seams.
const STEP_ROW_SEAMS: readonly number[] = [1, 5, 18, 21];
// First of the two frames of each direction on the walking sheet.
const WALK_FRAMES: Readonly<Record<Facing, number>> = { down: 0, up: 2, left: 4, right: 6 };
// Parts of the variation that the walking robot keeps, as rows and columns of the neutral frame.
const HEAD_END: number = 15;
const CHEST: Area = { x: 6, y: 18, width: 8, height: 6 };

const BLACK: string = '000000';
const WHITE: string = 'ffffff';

function parseLayers(source: string): Layer[] {
	return Array.from(
		source.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g),
		(path: RegExpExecArray): Layer => ({
			fill: path[1] ?? '',
			rects: Array.from(
				(path[2] ?? '').matchAll(/M(\d+) (\d+)h(\d+)v(\d+)/g),
				(rect: RegExpExecArray): Area => ({
					x: Number(rect[1]),
					y: Number(rect[2]),
					width: Number(rect[3]),
					height: Number(rect[4]),
				}),
			),
		}),
	);
}

function frameLayers(
	sheet: readonly Layer[],
	frame: number,
	from: number,
	to: number,
	shift: number,
): Layer[] {
	const left: number = frame * FRAME_STRIDE;
	return sheet.map(({ fill, rects }: Layer): Layer => ({
		fill,
		rects: rects
			.filter(
				({ x, y, height }: Area): boolean =>
					x >= left && x < left + FRAME_STRIDE && y < to && y + height > from,
			)
			.map(({ x, y, width, height }: Area): Area => {
				const top: number = Math.max(y, from);
				return {
					x: x - left - FRAME_INSET,
					y: top + shift,
					width,
					height: Math.min(y + height, to) - top,
				};
			}),
	}));
}

function columnsOf(layers: readonly Layer[], from: number, to: number): Layer[] {
	return layers.map(({ fill, rects }: Layer): Layer => ({
		fill,
		rects: rects
			.filter(({ x, width }: Area): boolean => x < to && x + width > from)
			.map(({ x, y, width, height }: Area): Area => {
				const left: number = Math.max(x, from);
				return { x: left, y, width: Math.min(x + width, to) - left, height };
			}),
	}));
}

function grown(edge: number, seams: readonly number[]): number {
	return edge + seams.filter((seam: number): boolean => seam < edge).length;
}

// Grows the art by repeating the plain columns and rows at the seams, so no pixel is resampled.
function stitch(
	layers: readonly Layer[],
	columns: readonly number[],
	rows: readonly number[],
	nudge: number,
): Layer[] {
	return layers.map(({ fill, rects }: Layer): Layer => ({
		fill,
		rects: rects.map(({ x, y, width, height }: Area): Area => {
			const left: number = grown(x, columns);
			const top: number = grown(y, rows);
			return {
				x: left + nudge,
				y: top,
				width: grown(x + width, columns) - left,
				height: grown(y + height, rows) - top,
			};
		}),
	}));
}

function raster(
	width: number,
	height: number,
	layers: readonly Layer[],
	paint: Paint,
): HTMLCanvasElement {
	const surface: HTMLCanvasElement = document.createElement('canvas');
	surface.width = width;
	surface.height = height;
	const context: CanvasRenderingContext2D | null = surface.getContext('2d');
	if (!context) return surface;
	for (const { fill, rects } of layers) {
		const path: Path2D = new Path2D();
		for (const rect of rects) path.rect(rect.x, rect.y, rect.width, rect.height);
		context.globalAlpha = 1;
		paint(context, fill);
		context.fill(path);
	}
	return surface;
}

function asDrawn(context: CanvasRenderingContext2D, fill: string): void {
	context.fillStyle = fill;
}

function mix(color: string, other: string, amount: number): string {
	const channels: string[] = [0, 2, 4].map((offset: number): string => {
		const from: number = parseInt(color.replace('#', '').slice(offset, offset + 2), 16);
		const to: number = parseInt(other.replace('#', '').slice(offset, offset + 2), 16);
		return Math.round(from + (to - from) * amount)
			.toString(16)
			.padStart(2, '0');
	});
	return ['#', ...channels].join('');
}

function paletteOf(base: string, off: boolean): Paint {
	const colors: Readonly<Record<string, string>> = {
		K: mix(base, dark.bg, 0.8),
		D: mix(base, BLACK, 0.4),
		B: base,
		L: mix(base, WHITE, 0.3),
		W: mix(base, WHITE, 0.6),
		E: off ? mix(dark['robot-metal'], BLACK, 0.53) : mix(base, WHITE, 0.84),
		V: dark['robot-visor'],
		X: dark['robot-mouth'],
		M: dark['robot-neck'],
		N: dark['robot-metal'],
		G: dark['robot-waist'],
	};
	return (context: CanvasRenderingContext2D, fill: string): void => {
		if (fill === 'S') {
			context.fillStyle = dark['scene-label'];
			context.globalAlpha = SHADOW_ALPHA;
			return;
		}
		context.fillStyle = colors[fill] ?? base;
	};
}

function lookOf(agentType: string, color: number | undefined): Look {
	const look: AgentLook = agentLook(agentType);
	return { base: spriteStyle(color ?? look.color)['--sprite-base'], variant: variantOf(look) };
}

export function createOfficeSprites(): OfficeSprites {
	const poseLayers: Layer[] = parseLayers(poseSheet);
	const variationLayers: Layer[] = parseLayers(variationSheet);
	const walkLayers: Layer[] = parseLayers(walkSheet);
	const cache: Map<string, HTMLCanvasElement> = new Map<string, HTMLCanvasElement>();

	// Seen from the front the whole head is the variation's; from the sides only the chest is.
	function walkingLayers(variant: number, { facing, step }: Walk): Layer[] {
		const frame: number = WALK_FRAMES[facing] + step;
		const headTop: number = ANTENNA_HEIGHT - step;
		if (facing === 'up') return frameLayers(walkLayers, frame, headTop, ROBOT_HEIGHT, 0);
		const chest: Layer[] = columnsOf(
			frameLayers(variationLayers, variant, CHEST.y, CHEST.y + CHEST.height, -step),
			CHEST.x,
			CHEST.x + CHEST.width,
		);
		if (facing !== 'down') {
			return [...frameLayers(walkLayers, frame, headTop, ROBOT_HEIGHT, 0), ...chest];
		}
		return [
			...frameLayers(walkLayers, frame, HEAD_END - step, ROBOT_HEIGHT, 0),
			...frameLayers(variationLayers, variant, ANTENNA_HEIGHT, HEAD_END, -step),
			...chest,
		];
	}

	function bodyLayers(variant: number, pose: Pose): Layer[] {
		if (pose === 'standing') {
			return frameLayers(variationLayers, variant, ANTENNA_HEIGHT, ROBOT_HEIGHT, 0);
		}
		return frameLayers(
			poseLayers,
			pose === 'off' ? OFF_FRAME : BACK_FRAME,
			ANTENNA_HEIGHT + POSE_TOP,
			ROBOT_HEIGHT + POSE_TOP,
			-POSE_TOP,
		);
	}

	function robotLayers(variant: number, pose: Pose, walk: Walk | undefined): Layer[] {
		const step: number = walk?.step ?? 0;
		const rows: readonly number[] = step === 0 ? ROW_SEAMS : STEP_ROW_SEAMS;
		// On the step frame the antenna goes up with the body and loses its top row.
		const antenna: Layer[] = frameLayers(variationLayers, variant, step, ANTENNA_HEIGHT, -step);
		const body: Layer[] = walk ? walkingLayers(variant, walk) : bodyLayers(variant, pose);
		return [
			...stitch(antenna, [], rows, ANTENNA_NUDGE),
			...stitch(body, COLUMN_SEAMS, rows, 0),
		];
	}

	function robot(agentType: string, pose: Pose, color?: number, walk?: Walk): HTMLCanvasElement {
		const { base, variant }: Look = lookOf(agentType, color);
		const paint: string = pose === 'off' ? dark['robot-metal'] : base;
		const key: string = [paint, variant, pose, walk?.facing, walk?.step].join('|');
		const cached: HTMLCanvasElement | undefined = cache.get(key);
		if (cached) return cached;
		const sprite: HTMLCanvasElement = raster(
			grown(ROBOT_WIDTH, COLUMN_SEAMS),
			grown(pose === 'seated' ? SEATED_HEIGHT : ROBOT_HEIGHT, ROW_SEAMS),
			robotLayers(variant, pose, walk),
			paletteOf(paint, pose === 'off'),
		);
		cache.set(key, sprite);
		return sprite;
	}

	return {
		scene: raster(
			MAP_WIDTH,
			MAP_HEIGHT,
			[...parseLayers(scene), ...parseLayers(movedFurniture)],
			asDrawn,
		),
		orchestrator: raster(22, 36, parseLayers(orchestratorArt), asDrawn),
		chair: raster(20, 36, parseLayers(chairArt), asDrawn),
		robot,
	};
}
