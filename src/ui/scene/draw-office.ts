import {
	chairArea,
	floorBesideChair,
	MAP_HEIGHT,
	MAP_WIDTH,
	ORCHESTRATOR_SEAT,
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

const CHAIR_ART_OFFSET: Point = { x: 1, y: 4 };

function mapLayer(): { surface: HTMLCanvasElement; context: CanvasRenderingContext2D } | null {
	const surface: HTMLCanvasElement = document.createElement('canvas');
	surface.width = MAP_WIDTH;
	surface.height = MAP_HEIGHT;
	const context: CanvasRenderingContext2D | null = surface.getContext('2d');
	return context && { surface, context };
}

function drawActor(
	context: CanvasRenderingContext2D,
	sprites: OfficeSprites,
	{ agentType, pose, x, y, color }: Actor,
): void {
	context.drawImage(sprites.robot(agentType, pose, color), Math.round(x), Math.round(y));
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
	const floor: ReturnType<typeof mapLayer> = mapLayer();
	const frame: ReturnType<typeof mapLayer> = mapLayer();
	if (!floor || !frame) return;

	floor.context.drawImage(sprites.scene, 0, 0);
	floor.context.fillStyle = shadeColor;
	floor.context.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

	frame.context.drawImage(floor.surface, 0, 0);
	for (const actor of actors) {
		if (actor.pose !== 'seated') continue;
		const chair: Area = chairArea(actor);
		const source: Point = floorBesideChair(chair);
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
