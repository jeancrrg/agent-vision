import type { AgentAntenna, AgentVisor } from '../../domain/agent-look';
import { dark } from '../tokens/tokens';

const SPRITE_BASES: readonly string[] = [
	dark.a1,
	dark.a2,
	dark.a3,
	dark.a4,
	dark.a5,
	dark.a6,
	dark.a7,
	dark.a8,
	dark.a9,
	dark.a10,
	dark.a11,
	dark.a12,
];

export function spriteStyle(
	color: number | null,
): React.CSSProperties & Record<'--sprite-base', string> {
	const base: string | undefined = color === null ? dark.orchestrator : SPRITE_BASES[color - 1];
	return { '--sprite-base': base ?? dark.orchestrator };
}

export type SpritePart =
	| 'outline'
	| 'body'
	| 'light'
	| 'base'
	| 'shade'
	| 'eye'
	| 'visor'
	| 'mouth'
	| 'neck'
	| 'metal'
	| 'waist';

const PART_VARIABLES: Readonly<Record<SpritePart, string>> = {
	outline: '--sprite-outline',
	body: '--sprite-body',
	light: '--sprite-light',
	base: '--sprite-base',
	shade: '--sprite-shade',
	eye: '--sprite-eye',
	visor: '--robot-visor',
	mouth: '--robot-mouth',
	neck: '--robot-neck',
	metal: '--robot-metal',
	waist: '--robot-waist',
};

export function partVariable(part: SpritePart): string {
	return PART_VARIABLES[part];
}

export interface SpriteLayer {
	part: SpritePart;
	path: string;
}

const PARTS: Readonly<Record<string, SpritePart>> = {
	'#': 'outline',
	c: 'body',
	l: 'light',
	B: 'base',
	s: 'shade',
	o: 'eye',
	v: 'visor',
	g: 'mouth',
	p: 'neck',
	m: 'metal',
	k: 'waist',
};

const ANTENNAS: Readonly<Record<AgentAntenna, readonly string[]>> = {
	single: [
		'........####........',
		'.........mm.........',
		'.........mm.........',
		'.........mm.........',
	],
	double: [
		'....#l##....#l##....',
		'....####....####....',
		'.....mm......mm.....',
		'.....mm......mm.....',
	],
	box: [
		'.......######.......',
		'.......#plpp#.......',
		'.......#pppp#.......',
		'.......######.......',
	],
};

const HEAD_TOP: readonly string[] = [
	'...##############...',
	'...#clllcccccccc#...',
	'...#cccccccccccc#...',
	'...#cBBBBBBBBBBs#...',
];

const VISORS: Readonly<Record<AgentVisor, readonly string[]>> = {
	screen: [
		'...#c##########s#...',
		'.###c#vlovvoov#s###.',
		'.m##c#voovvoov#s##m.',
		'.m##c#vvvvvvvv#s##m.',
		'.###c##########s###.',
	],
	band: [
		'...#c##########s#...',
		'.###c#vlooooov#s###.',
		'.m##c#voooooov#s##m.',
		'.m##c#vvvvvvvv#s##m.',
		'.###c##########s###.',
	],
	lenses: [
		'...#c####BB####s#...',
		'.###c#oo#mm#oo#s###.',
		'.m##c#oo#BB#oo#s##m.',
		'.m##c#vv#BB#vv#s##m.',
		'.###c####BB####s###.',
	],
};

const BODY: readonly string[] = [
	'...#cBggggggBBBs#...',
	'...#ssssssssssss#...',
	'...##############...',
	'..###pppppppppp###..',
	'###cccccccccccccc###',
	'#B#ccc########ccc#B#',
	'#B#cBB#kkkkkk#BBs#B#',
];

export const SPRITE_SIZE: number = 20;

export function robotSprite(antenna: AgentAntenna, visor: AgentVisor): SpriteLayer[] {
	const rows: string[] = [...ANTENNAS[antenna], ...HEAD_TOP, ...VISORS[visor], ...BODY];
	const paths: Map<SpritePart, string> = new Map<SpritePart, string>();
	rows.forEach((row: string, y: number): void => {
		for (const run of row.matchAll(/([^.])\1*/g)) {
			const part: SpritePart | undefined = PARTS[run[1] ?? ''];
			if (!part) continue;
			const width: number = run[0].length;
			paths.set(part, `${paths.get(part) ?? ''}M${run.index} ${y}h${width}v1h-${width}z`);
		}
	});
	return [...paths].map(([part, path]: [SpritePart, string]): SpriteLayer => ({ part, path }));
}
