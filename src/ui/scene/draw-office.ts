import {
	chairArea,
	floorBesideChair,
	floorBesideVisitorChair,
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
	VISITOR_SEATS,
	type Actor,
	type Area,
	type Point,
} from './office-plan';
import type { OfficeSprites } from './office-sprites';

export interface OfficeFrame {
	sprites: OfficeSprites;
	shadeColor: string;
	actors: readonly Actor[];
	vacant?: boolean;
}

interface MapLayer {
	surface: HTMLCanvasElement;
	context: CanvasRenderingContext2D;
}

interface Layers {
	floor: MapLayer;
	frame: MapLayer;
}

const CHAIR_ART_OFFSET: Point = { x: 1, y: 4 };

// Kept for each target, as the office is drawn once a frame while the robots walk.
const layersByTarget: WeakMap<CanvasRenderingContext2D, Layers> = new WeakMap<
	CanvasRenderingContext2D,
	Layers
>();

function mapLayer(): MapLayer | null {
	const surface: HTMLCanvasElement = document.createElement('canvas');
	surface.width = MAP_WIDTH;
	surface.height = MAP_HEIGHT;
	const context: CanvasRenderingContext2D | null = surface.getContext('2d');
	return context && { surface, context };
}

function layersOf(target: CanvasRenderingContext2D): Layers | null {
	const kept: Layers | undefined = layersByTarget.get(target);
	if (kept) return kept;
	const floor: MapLayer | null = mapLayer();
	const frame: MapLayer | null = mapLayer();
	if (!floor || !frame) return null;
	const layers: Layers = { floor, frame };
	layersByTarget.set(target, layers);
	return layers;
}

// The floor that covers the chair of the scene where a robot sits.
function floorUnder({ spot, x }: Actor, chair: Area): Point {
	if (spot !== 'visitor') return floorBesideChair(chair);
	return floorBesideVisitorChair(x === VISITOR_SEATS[0].x ? 0 : 1);
}

function drawActor(
	context: CanvasRenderingContext2D,
	sprites: OfficeSprites,
	{ agentType, pose, x, y, color, walk }: Actor,
): void {
	context.drawImage(sprites.robot(agentType, pose, color, walk), Math.round(x), Math.round(y));
	if (pose !== 'seated') return;
	context.drawImage(
		sprites.chair,
		Math.round(x) + CHAIR_ART_OFFSET.x,
		Math.round(y) + CHAIR_ART_OFFSET.y,
	);
}

export function drawOffice(
	target: CanvasRenderingContext2D,
	{ sprites, shadeColor, actors, vacant = false }: OfficeFrame,
): void {
	const layers: Layers | null = layersOf(target);
	if (!layers) return;
	const { floor, frame }: Layers = layers;

	floor.context.drawImage(sprites.scene, 0, 0);
	floor.context.fillStyle = shadeColor;
	floor.context.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

	frame.context.drawImage(floor.surface, 0, 0);
	for (const actor of actors) {
		if (actor.pose !== 'seated') continue;
		const chair: Area = chairArea(actor);
		const source: Point = floorUnder(actor, chair);
		frame.context.drawImage(
			floor.surface,
			source.x,
			source.y,
			chair.width,
			chair.height,
			chair.x,
			chair.y,
			chair.width,
			chair.height,
		);
	}
	if (!vacant) {
		frame.context.drawImage(sprites.orchestrator, ORCHESTRATOR_SEAT.x, ORCHESTRATOR_SEAT.y);
	}
	for (const actor of actors) drawActor(frame.context, sprites, actor);

	target.imageSmoothingEnabled = false;
	target.drawImage(frame.surface, 0, 0, target.canvas.width, target.canvas.height);
}
