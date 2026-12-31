import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { drawOffice } from './draw-office';
import type { Actor, Pose, Spot } from './office-plan';
import type { OfficeSprites } from './office-sprites';

interface Draw {
	source: HTMLCanvasElement;
	args: number[];
}

interface Recorded {
	draws: Draw[];
	fills: { fillStyle: string; args: number[] }[];
}

const records: Map<HTMLCanvasElement, Recorded> = new Map<HTMLCanvasElement, Recorded>();

function fakeContext(surface: HTMLCanvasElement): object {
	const record: Recorded = { draws: [], fills: [] };
	records.set(surface, record);
	return {
		canvas: surface,
		fillStyle: '',
		imageSmoothingEnabled: true,
		drawImage(source: HTMLCanvasElement, ...args: number[]): void {
			record.draws.push({ source, args });
		},
		fillRect(this: { fillStyle: string }, ...args: number[]): void {
			record.fills.push({ fillStyle: this.fillStyle, args });
		},
	};
}

function surface(): HTMLCanvasElement {
	return document.createElement('canvas');
}

const robots: Map<string, HTMLCanvasElement> = new Map<string, HTMLCanvasElement>();

const sprites: OfficeSprites = {
	scene: surface(),
	orchestrator: surface(),
	chair: surface(),
	robot: (agentType: string, pose: Pose, _color?: number, walk?: Actor['walk']) => {
		const way: string = walk ? `|${walk.facing}|${walk.step}` : '';
		const key: string = `${agentType}|${pose}${way}`;
		const sprite: HTMLCanvasElement = robots.get(key) ?? surface();
		robots.set(key, sprite);
		return sprite;
	},
};

const spots: Readonly<Record<Pose, Spot>> = { seated: 'bay', standing: 'rest', off: 'charging' };

function actor(agentType: string, pose: Pose, x: number, y: number): Actor {
	return { agentType, pose, spot: spots[pose], x, y, state: 'done', lost: false };
}

function draw(
	actors: readonly Actor[],
	shadeColor: string = 'transparent',
): { target: Recorded; floor: Recorded; frame: Recorded; context: CanvasRenderingContext2D } {
	records.clear();
	const created: HTMLCanvasElement[] = [];
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
		this: HTMLCanvasElement,
	): never {
		created.push(this);
		return fakeContext(this) as never;
	});
	const screen: HTMLCanvasElement = surface();
	screen.width = 1100;
	screen.height = 700;
	const context: CanvasRenderingContext2D | null = screen.getContext('2d');
	if (!context) throw new Error('no context');
	drawOffice(context, { sprites, shadeColor, actors });
	const [target, floor, frame]: (Recorded | undefined)[] = created.map(
		(item: HTMLCanvasElement): Recorded | undefined => records.get(item),
	);
	if (!target || !floor || !frame) throw new Error('missing layers');
	return { target, floor, frame, context };
}

describe('drawOffice', () => {
	afterEach((): void => {
		vi.restoreAllMocks();
	});

	it.each(['transparent', 'rgb(14 22 38 / 45%)'])(
		'should veil the whole floor with %s when that is the shade color',
		(shade: string) => {
			const { floor } = draw([], shade);

			expect(floor.draws).toEqual([{ source: sprites.scene, args: [0, 0] }]);
			expect(floor.fills).toEqual([{ fillStyle: shade, args: [0, 0, 550, 350] }]);
		},
	);

	it('should draw the orchestrator at its seat when there are no actors', () => {
		const { frame } = draw([]);

		expect(frame.draws).toHaveLength(2);
		expect(frame.draws[1]).toEqual({ source: sprites.orchestrator, args: [427, 46] });
	});

	it('should erase the empty chair and draw the occupied one when the actor is seated', () => {
		const { frame } = draw([actor('alpha', 'seated', 51, 76)]);

		const erase: Draw | undefined = frame.draws[1];
		expect(erase?.args).toEqual([52, 107, 21, 22, 52, 85, 21, 22]);
		expect(frame.draws.slice(2)).toEqual([
			{ source: sprites.orchestrator, args: [427, 46] },
			{ source: sprites.robot('alpha', 'seated'), args: [51, 76] },
			{ source: sprites.chair, args: [52, 80] },
		]);
	});

	it.each<[string, number, number[]]>([
		['left', 386, [407, 124, 21, 22, 387, 124, 21, 22]],
		['right', 450, [431, 124, 21, 22, 451, 124, 21, 22]],
	])(
		'should erase the %s visitor chair with the floor beside it when a robot sits there',
		(_side: string, x: number, erased: number[]) => {
			const { frame } = draw([{ ...actor('alpha', 'seated', x, 115), spot: 'visitor' }]);

			expect(frame.draws[1]?.args).toEqual(erased);
			expect(frame.draws.slice(3)).toEqual([
				{ source: sprites.robot('alpha', 'seated'), args: [x, 115] },
				{ source: sprites.chair, args: [x + 1, 119] },
			]);
		},
	);

	it('should draw the walking frame of the direction and step when the actor walks', () => {
		const { frame } = draw([
			{
				...actor('alpha', 'standing', 400, 200),
				spot: 'walking',
				walk: { facing: 'left', step: 1 },
			},
		]);

		expect(frame.draws.at(-1)?.source).toBe(
			sprites.robot('alpha', 'standing', undefined, { facing: 'left', step: 1 }),
		);
		expect(frame.draws.at(-1)?.source).not.toBe(sprites.robot('alpha', 'standing'));
	});

	it('should reuse its layers when it draws again on the same target', () => {
		const { context } = draw([]);
		const created: Mock = vi.spyOn(document, 'createElement');

		drawOffice(context, { sprites, shadeColor: 'transparent', actors: [] });

		expect(created).not.toHaveBeenCalled();
	});

	it.each<[Pose]>([['standing'], ['off']])(
		'should draw neither a chair nor a floor patch when the pose is %s',
		(pose: Pose) => {
			const { frame } = draw([actor('alpha', pose, 400, 200)]);

			expect(frame.draws.slice(1)).toEqual([
				{ source: sprites.orchestrator, args: [427, 46] },
				{ source: sprites.robot('alpha', pose), args: [400, 200] },
			]);
		},
	);

	it('should snap the robots to whole art pixels', () => {
		const { frame } = draw([actor('alpha', 'standing', 400.6, 200.4)]);

		expect(frame.draws.at(-1)?.args).toEqual([401, 200]);
	});

	it('should draw the actors in the given order', () => {
		const { frame } = draw([
			actor('alpha', 'standing', 400, 200),
			actor('beta', 'standing', 410, 240),
		]);

		expect(frame.draws.slice(-2).map(({ source }: Draw): HTMLCanvasElement => source)).toEqual([
			sprites.robot('alpha', 'standing'),
			sprites.robot('beta', 'standing'),
		]);
	});

	it('should copy the composed frame to the target without smoothing', () => {
		const { target, context } = draw([]);

		expect(context.imageSmoothingEnabled).toBe(false);
		expect(target.draws).toHaveLength(1);
		expect(target.draws[0]?.args).toEqual([0, 0, 1100, 700]);
	});

	it('should draw nothing when the offscreen layers have no context', () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
		const drawImage: ReturnType<typeof vi.fn> = vi.fn();

		drawOffice({ drawImage } as unknown as CanvasRenderingContext2D, {
			sprites,
			shadeColor: 'transparent',
			actors: [],
		});

		expect(drawImage).not.toHaveBeenCalled();
	});
});
