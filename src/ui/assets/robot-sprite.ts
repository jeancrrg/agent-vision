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
