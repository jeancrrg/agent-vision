import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentLook } from '../../domain/agent-look';
import scene from '../assets/pixel/cena-dia.svg?raw';
import { dark } from '../tokens/tokens';
import { createOfficeSprites, type OfficeSprites } from './office-sprites';
import { type Pose } from './office-plan';
import orchestratorArt from './orchestrator.svg?raw';
import chairArt from './seated-chair.svg?raw';

interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

interface FillCall {
	fillStyle: string;
	alpha: number;
	rects: Rect[];
}

class FakePath2D {
	readonly rects: Rect[] = [];

	rect(x: number, y: number, width: number, height: number): void {
		this.rects.push({ x, y, width, height });
	}
}

const fills: Map<HTMLCanvasElement, FillCall[]> = new Map<HTMLCanvasElement, FillCall[]>();

function fakeContext(surface: HTMLCanvasElement): object {
	const calls: FillCall[] = [];
	fills.set(surface, calls);
	return {
		fillStyle: '',
		globalAlpha: 1,
		fill(this: { fillStyle: string; globalAlpha: number }, path: FakePath2D): void {
			calls.push({ fillStyle: this.fillStyle, alpha: this.globalAlpha, rects: path.rects });
		},
	};
}

function callsOf(surface: HTMLCanvasElement): FillCall[] {
	return fills.get(surface) ?? [];
}

function drawn(surface: HTMLCanvasElement): FillCall[] {
	return callsOf(surface).filter(({ rects }: FillCall): boolean => rects.length > 0);
}

function colorsOf(surface: HTMLCanvasElement): Set<string> {
	return new Set(
		drawn(surface).map(({ fillStyle }: FillCall): string => fillStyle.toLowerCase()),
	);
}

function rectCount(surface: HTMLCanvasElement): number {
	return callsOf(surface).reduce(
		(total: number, { rects }: FillCall): number => total + rects.length,
		0,
	);
}

function commandsIn(svg: string): number {
	return Array.from(svg.matchAll(/<path fill="[^"]+" d="([^"]+)"/g)).reduce(
		(total: number, path: RegExpExecArray): number =>
			total + ((path[1] ?? '').match(/[Mm]/g)?.length ?? 0),
		0,
	);
}

function baseOf(agentType: string): string {
	const palette: Readonly<Record<string, string>> = dark;
	return (palette[`a${agentLook(agentType).color}`] ?? '').toLowerCase();
}

function namesWith(count: number): string[] {
	const byLook: Map<string, string> = new Map<string, string>();
	for (let index: number = 0; byLook.size < count && index < 5000; index += 1) {
		const name: string = `agent-${index}`;
		const key: string = JSON.stringify(agentLook(name));
		if (!byLook.has(key)) byLook.set(key, name);
	}
	return [...byLook.values()];
}

function twins(): [string, string] {
	const seen: Map<string, string> = new Map<string, string>();
	for (let index: number = 0; index < 5000; index += 1) {
		const name: string = `agent-${index}`;
		const key: string = JSON.stringify(agentLook(name));
		const other: string | undefined = seen.get(key);
		if (other) return [other, name];
		seen.set(key, name);
	}
	throw new Error('no twins found');
}

describe('createOfficeSprites', () => {
	let sprites: OfficeSprites;

	beforeEach((): void => {
		fills.clear();
		vi.stubGlobal('Path2D', FakePath2D);
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
			this: HTMLCanvasElement,
		): never {
			return fakeContext(this) as never;
		});
		sprites = createOfficeSprites();
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('should rasterize the scene at the size of the logical map', () => {
		expect(sprites.scene.width).toBe(550);
		expect(sprites.scene.height).toBe(350);
	});

	it.each([
		['scene', scene],
		['orchestrator', orchestratorArt],
		['chair', chairArt],
	] as const)(
		'should rasterize every rectangle of the approved %s art',
		(key: 'scene' | 'orchestrator' | 'chair', source: string) => {
			expect(commandsIn(source)).toBeGreaterThan(0);
			expect(rectCount(sprites[key])).toBe(commandsIn(source));
		},
	);

	it('should paint the scene with the wall color of the approved art', () => {
		expect(colorsOf(sprites.scene)).toContain(dark['scene-wall'].toLowerCase());
	});

	it('should draw the orchestrator larger than an agent robot and in gold', () => {
		const robot: HTMLCanvasElement = sprites.robot('alpha', 'standing');

		expect(sprites.orchestrator.width).toBeGreaterThan(robot.width);
		expect(sprites.orchestrator.height).toBeGreaterThan(robot.height);
		expect(colorsOf(sprites.orchestrator)).toContain('#f2b83d');
	});

	it.each<[Pose, number]>([
		['seated', 24],
		['standing', 32],
		['off', 32],
	])('should size the robot sprite when the pose is %s', (pose: Pose, height: number) => {
		const robot: HTMLCanvasElement = sprites.robot('alpha', pose);

		expect(robot.width).toBe(20);
		expect(robot.height).toBe(height);
		expect(drawn(robot).length).toBeGreaterThan(0);
	});

	it.each<[Pose]>([['seated'], ['standing'], ['off']])(
		'should keep every rectangle inside the frame width when the pose is %s',
		(pose: Pose) => {
			const rects: Rect[] = drawn(sprites.robot('alpha', pose)).flatMap(
				(call: FillCall): Rect[] => call.rects,
			);

			for (const { x, y, width, height } of rects) {
				expect(x).toBeGreaterThanOrEqual(0);
				expect(x + width).toBeLessThanOrEqual(20);
				expect(y).toBeGreaterThanOrEqual(0);
				expect(height).toBeGreaterThan(0);
			}
		},
	);

	it.each(namesWith(8))(
		'should tint the robot with the color of the agent %s',
		(name: string) => {
			expect(colorsOf(sprites.robot(name, 'standing'))).toContain(baseOf(name));
		},
	);

	it('should paint the fixed parts with the robot tokens', () => {
		const colors: Set<string> = new Set<string>(
			callsOf(sprites.robot('alpha', 'standing')).map(({ fillStyle }: FillCall): string =>
				fillStyle.toLowerCase(),
			),
		);

		for (const part of [
			'robot-visor',
			'robot-mouth',
			'robot-neck',
			'robot-metal',
			'robot-waist',
		] as const) {
			expect(colors).toContain(dark[part].toLowerCase());
		}
	});

	it('should only paint valid hexadecimal colors or the shadow token', () => {
		for (const pose of ['seated', 'standing', 'off'] as const) {
			for (const { fillStyle } of drawn(sprites.robot('alpha', pose))) {
				expect(fillStyle.toLowerCase()).toMatch(/^(#[0-9a-f]{6}|rgb\(13 20 36 \/ 86%\))$/);
			}
		}
	});

	it('should draw the shadow translucent with the label token and restore the alpha afterwards', () => {
		const calls: FillCall[] = drawn(sprites.robot('alpha', 'standing'));
		const shadows: FillCall[] = calls.filter(({ alpha }: FillCall): boolean => alpha !== 1);

		expect(shadows.length).toBeGreaterThan(0);
		for (const shadow of shadows) {
			expect(shadow.alpha).toBeCloseTo(0.21);
			expect(shadow.fillStyle).toBe(dark['scene-label']);
		}
		expect(
			calls.filter(({ fillStyle }: FillCall): boolean => fillStyle.startsWith('#')),
		).toEqual(calls.filter(({ alpha }: FillCall): boolean => alpha === 1));
	});

	it('should paint a robot without signal in gray instead of the agent color', () => {
		const colors: Set<string> = colorsOf(sprites.robot('alpha', 'off'));

		expect(colors).toContain(dark['robot-metal'].toLowerCase());
		expect(colors).not.toContain(baseOf('alpha'));
	});

	it('should turn the eyes dark when the robot has no signal', () => {
		const lit: Set<string> = colorsOf(sprites.robot('alpha', 'standing'));
		const off: Set<string> = colorsOf(sprites.robot('alpha', 'off'));

		expect(off).toContain('#3a3f48');
		expect(lit).not.toContain('#3a3f48');
	});

	it('should reuse the canvas when the same agent is requested again in the same pose', () => {
		const first: HTMLCanvasElement = sprites.robot('alpha', 'seated');
		const rasterized: number = fills.size;

		expect(sprites.robot('alpha', 'seated')).toBe(first);
		expect(fills.size).toBe(rasterized);
	});

	it('should use a different canvas when the pose changes', () => {
		expect(sprites.robot('alpha', 'seated')).not.toBe(sprites.robot('alpha', 'standing'));
	});

	it('should share the canvas when two agents have the same look', () => {
		const [first, second]: [string, string] = twins();

		expect(sprites.robot(first, 'standing')).toBe(sprites.robot(second, 'standing'));
	});

	it('should not share the canvas when two agents look different', () => {
		const [first, second]: string[] = namesWith(2);

		expect(sprites.robot(first ?? '', 'standing')).not.toBe(
			sprites.robot(second ?? '', 'standing'),
		);
	});

	it('should draw the same agent identically when the sprites are created again', () => {
		const first: FillCall[] = callsOf(sprites.robot('alpha', 'standing'));
		const again: FillCall[] = callsOf(createOfficeSprites().robot('alpha', 'standing'));

		expect(again).toEqual(first);
	});

	it('should return blank surfaces without failing when there is no 2d context', () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
		fills.clear();

		const blank: OfficeSprites = createOfficeSprites();

		expect(blank.scene.width).toBe(550);
		expect(blank.robot('alpha', 'standing').width).toBe(20);
		expect(fills.size).toBe(0);
	});
});
