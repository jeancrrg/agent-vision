import { SPRITE_SIZE, type SpriteLayer, type SpritePart } from '../assets/robot-sprite';
import type { OfficeArt } from './office-art';
import type {
	AgentSpot,
	Area,
	ArtName,
	OfficeMap,
	Placement,
	Point,
	TiledArea,
} from './office-map';

export type Pose = 'desk' | 'off' | 'rest';

export interface Robot {
	sprite: SpriteLayer[];
	colors: (part: SpritePart) => string;
}

export interface Actor {
	pose: Pose;
	robot: Robot;
}

export interface OfficeScene {
	map: OfficeMap;
	art: OfficeArt;
	pixel: number;
	wallColor: string;
	shadeColor: string;
	orchestrator: Robot;
	actors: Actor[];
}

const SCREEN_LINES: readonly Area[] = [
	{ x: 43, y: 5, width: 12, height: 1 },
	{ x: 43, y: 7, width: 8, height: 1 },
	{ x: 45, y: 9, width: 10, height: 1 },
	{ x: 43, y: 11, width: 6, height: 1 },
	{ x: 45, y: 13, width: 10, height: 1 },
	{ x: 57, y: 13, width: 2, height: 2 },
];

function imageOf(art: OfficeArt, name: ArtName): HTMLImageElement {
	const image: HTMLImageElement | undefined = art.get(name);
	if (!image) throw new Error(name);
	return image;
}

function place(context: CanvasRenderingContext2D, art: OfficeArt, item: Placement): void {
	context.drawImage(imageOf(art, item.art), item.x, item.y);
}

function tile(context: CanvasRenderingContext2D, art: OfficeArt, area: TiledArea): void {
	const image: HTMLImageElement = imageOf(art, area.art);
	const stepX: number = image.width;
	const stepY: number = image.height;
	context.save();
	context.beginPath();
	context.rect(area.x, area.y, area.width, area.height);
	context.clip();
	for (let y: number = area.y; y < area.y + area.height; y += stepY) {
		for (let x: number = area.x; x < area.x + area.width; x += stepX) {
			context.drawImage(image, x, y);
		}
	}
	context.restore();
}

function drawRobot(
	context: CanvasRenderingContext2D,
	{ sprite, colors }: Robot,
	{ x, y }: Point,
	size: number,
): void {
	context.save();
	context.translate(x, y);
	context.scale(size / SPRITE_SIZE, size / SPRITE_SIZE);
	for (const { part, path } of sprite) {
		context.fillStyle = colors(part);
		context.fill(new Path2D(path));
	}
	context.restore();
}

function shadedChair({ art, pixel, shadeColor }: OfficeScene): HTMLCanvasElement {
	const image: HTMLImageElement = imageOf(art, 'chair');
	const layer: HTMLCanvasElement = document.createElement('canvas');
	layer.width = image.width * pixel;
	layer.height = image.height * pixel;
	const context: CanvasRenderingContext2D | null = layer.getContext('2d');
	if (!context) return layer;
	context.imageSmoothingEnabled = false;
	context.drawImage(image, 0, 0, layer.width, layer.height);
	context.globalCompositeOperation = 'source-atop';
	context.fillStyle = shadeColor;
	context.fillRect(0, 0, layer.width, layer.height);
	return layer;
}

export function drawOffice(context: CanvasRenderingContext2D, scene: OfficeScene): void {
	const { map, art, pixel, wallColor, shadeColor, orchestrator, actors }: OfficeScene = scene;
	context.setTransform(pixel, 0, 0, pixel, 0, 0);
	context.imageSmoothingEnabled = false;

	for (const area of map.tiles) tile(context, art, area);
	context.fillStyle = wallColor;
	for (const { x, y, width, height } of map.walls) context.fillRect(x, y, width, height);
	for (const item of map.furniture) place(context, art, item);
	for (const desk of map.desks) place(context, art, { art: 'desk', ...desk });
	map.spots.forEach((spot: AgentSpot, index: number): void => {
		if (actors[index]?.pose === 'off') {
			place(context, art, { art: 'chargingPad', x: spot.rest.x - 12, y: spot.rest.y - 8 });
		}
	});
	context.fillStyle = shadeColor;
	context.fillRect(0, 0, map.width, map.height);

	const chair: HTMLCanvasElement = shadedChair(scene);
	map.spots.forEach((spot: AgentSpot, index: number): void => {
		const actor: Actor | undefined = actors[index];
		if (!actor) return;
		if (actor.pose === 'desk') {
			context.fillStyle = actor.robot.colors('base');
			for (const { x, y, width, height } of SCREEN_LINES) {
				context.fillRect(spot.desk.x + x, spot.desk.y + y, width, height);
			}
			drawRobot(context, actor.robot, spot.seat, SPRITE_SIZE);
			context.drawImage(
				chair,
				spot.chair.x,
				spot.chair.y,
				chair.width / pixel,
				chair.height / pixel,
			);
		} else if (actor.pose === 'off') {
			place(context, art, { art: 'robotOff', ...spot.rest });
		} else {
			drawRobot(context, actor.robot, spot.rest, SPRITE_SIZE);
		}
	});

	const size: number = (SPRITE_SIZE * (pixel + 1)) / pixel;
	drawRobot(
		context,
		orchestrator,
		{ x: map.orchestrator.x - size / 2, y: map.orchestrator.y - size },
		size,
	);
}
