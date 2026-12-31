import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { agentLook } from '../../domain/agent-look';
import scene from '../assets/pixel/cena-dia.svg?raw';
import { dark } from '../tokens/tokens';
import movedFurniture from './moved-furniture.svg?raw';
import { createOfficeSprites, type OfficeSprites } from './office-sprites';
import { type Facing, type Pose } from './office-plan';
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
		['scene', [scene, movedFurniture]],
		['orchestrator', [orchestratorArt]],
		['chair', [chairArt]],
	] as const)(
		'should rasterize every rectangle of the approved %s art',
		(key: 'scene' | 'orchestrator' | 'chair', sources: readonly string[]) => {
			const expected: number = sources.reduce(
				(total: number, source: string): number => total + commandsIn(source),
				0,
			);

			expect(sources.every((source: string): boolean => commandsIn(source) > 0)).toBe(true);
			expect(rectCount(sprites[key])).toBe(expected);
		},
	);

	it('should paint the scene with the wall color of the approved art', () => {
		expect(colorsOf(sprites.scene)).toContain(dark['scene-wall'].toLowerCase());
	});

	it('should draw the orchestrator at the size of an agent robot and in gold', () => {
		const robot: HTMLCanvasElement = sprites.robot('alpha', 'standing');

		expect(sprites.orchestrator.width).toBe(robot.width);
		expect(sprites.orchestrator.height).toBe(robot.height);
		expect(colorsOf(sprites.orchestrator)).toContain('#f2b83d');
	});

	it.each<[Pose, number]>([
		['seated', 28],
		['standing', 36],
		['off', 36],
	])('should size the robot sprite when the pose is %s', (pose: Pose, height: number) => {
		const robot: HTMLCanvasElement = sprites.robot('alpha', pose);

		expect(robot.width).toBe(22);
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
				expect(x + width).toBeLessThanOrEqual(22);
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
		expect(blank.robot('alpha', 'standing').width).toBe(22);
		expect(fills.size).toBe(0);
	});

	// The color left on each pixel after every fill, in order.
	function pixelsOf(surface: HTMLCanvasElement): Map<string, string> {
		const pixels: Map<string, string> = new Map<string, string>();
		for (const { fillStyle, rects } of drawn(surface)) {
			for (const { x, y, width, height } of rects) {
				for (let column: number = x; column < x + width; column += 1) {
					for (let row: number = y; row < y + height; row += 1) {
						pixels.set(`${column},${row}`, fillStyle);
					}
				}
			}
		}
		return pixels;
	}

	function block(
		surface: HTMLCanvasElement,
		columns: [number, number],
		rows: [number, number],
	): (string | undefined)[] {
		const pixels: Map<string, string> = pixelsOf(surface);
		const colors: (string | undefined)[] = [];
		for (let row: number = rows[0]; row < rows[1]; row += 1) {
			for (let column: number = columns[0]; column < columns[1]; column += 1) {
				colors.push(pixels.get(`${column},${row}`));
			}
		}
		return colors;
	}

	const frames: [Facing, 0 | 1][] = (['down', 'up', 'left', 'right'] as const).flatMap(
		(facing: Facing): [Facing, 0 | 1][] => [
			[facing, 0],
			[facing, 1],
		],
	);

	it.each(frames)(
		'should size the walking frame 22 x 36 when facing %s on step %i',
		(facing: Facing, step: 0 | 1) => {
			const robot: HTMLCanvasElement = sprites.robot('alpha', 'standing', 1, {
				facing,
				step,
			});

			expect(robot.width).toBe(22);
			expect(robot.height).toBe(36);
			for (const { x, y, width, height } of drawn(robot).flatMap(
				({ rects }: FillCall): Rect[] => rects,
			)) {
				expect(x).toBeGreaterThanOrEqual(0);
				expect(y).toBeGreaterThanOrEqual(0);
				expect(x + width).toBeLessThanOrEqual(22);
				expect(y + height).toBeLessThanOrEqual(36);
			}
		},
	);

	// Head with the visor, and chest, as they are on the standing sprite.
	const head: [[number, number], [number, number]] = [
		[0, 22],
		[5, 17],
	];
	const chest: [[number, number], [number, number]] = [
		[7, 15],
		[20, 28],
	];

	it.each(namesWith(12))(
		'should keep the visor and chest of the standing robot %s when it walks to the front',
		(name: string) => {
			const standing: HTMLCanvasElement = sprites.robot(name, 'standing');

			for (const step of [0, 1] as const) {
				const walking: HTMLCanvasElement = sprites.robot(name, 'standing', undefined, {
					facing: 'down',
					step,
				});
				for (const [columns, [from, to]] of [head, chest]) {
					expect(block(walking, columns, [from - step, to - step])).toEqual(
						block(standing, columns, [from, to]),
					);
				}
			}
		},
	);

	it('should show no chest light when the robot walks away', () => {
		const away: HTMLCanvasElement = sprites.robot('alpha', 'standing', 1, {
			facing: 'up',
			step: 0,
		});

		expect(block(away, ...chest)).not.toEqual(
			block(sprites.robot('alpha', 'standing', 1), ...chest),
		);
	});

	it('should draw each direction and step on its own canvas and reuse it', () => {
		const drawnFrames: HTMLCanvasElement[] = frames.map(
			([facing, step]: [Facing, 0 | 1]): HTMLCanvasElement =>
				sprites.robot('alpha', 'standing', 1, { facing, step }),
		);

		expect(new Set(drawnFrames).size).toBe(8);
		expect(sprites.robot('alpha', 'standing', 1, { facing: 'down', step: 0 })).toBe(
			drawnFrames[0],
		);
	});
});

const exportWrite: Mock<(path: string, content: string) => Promise<void>> = vi.hoisted(() =>
	vi.fn<(path: string, content: string) => Promise<void>>(() => Promise.resolve()),
);

vi.mock('node:fs/promises', async (importOriginal: <T>() => Promise<T>) => ({
	...(await importOriginal<typeof import('node:fs/promises')>()),
	writeFile: exportWrite,
}));

describe('the walking frames export', () => {
	it('should produce the versioned sheet when the reference has not changed', async () => {
		const script: string = '../../../scripts/export-walk-frames.mjs';
		const sheet: string = 'src/ui/assets/pixel/robo-andando.svg';
		const { readFile, stat, writeFile } = await import('node:fs/promises');
		const code: string = await readFile('scripts/export-walk-frames.mjs', 'utf8');
		const written: number = (await stat(sheet)).mtimeMs;
		vi.spyOn(console, 'log').mockImplementation((): void => undefined);
		// Checked before the script runs, so that it can never write the real sheet.
		expect(code.match(/\bfrom\s+['"][^'"]+['"]|\bimport\s*\(/g)).toEqual([
			"from 'node:fs/promises'",
		]);
		expect(writeFile).toBe(exportWrite);

		await import(/* @vite-ignore */ script);

		const versioned: string = await readFile(sheet, 'utf8');
		expect(exportWrite).toHaveBeenCalledExactlyOnceWith(
			sheet,
			versioned.replaceAll('\r\n', '\n'),
		);
		expect((await stat(sheet)).mtimeMs).toBe(written);
	});
});
