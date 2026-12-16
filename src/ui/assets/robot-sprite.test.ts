import { describe, expect, it } from 'vitest';
import { dark } from '../tokens/tokens';
import { spriteStyle } from './robot-sprite';

const bases: readonly (readonly [number, string])[] = [
	[1, dark.a1],
	[2, dark.a2],
	[3, dark.a3],
	[4, dark.a4],
	[5, dark.a5],
	[6, dark.a6],
	[7, dark.a7],
	[8, dark.a8],
	[9, dark.a9],
	[10, dark.a10],
	[11, dark.a11],
	[12, dark.a12],
];

describe('spriteStyle', () => {
	it.each(bases)(
		'should use the dark palette color when the agent color is %i',
		(color: number, expected: string) => {
			expect(spriteStyle(color)).toEqual({ '--sprite-base': expected });
		},
	);

	it('should use the orchestrator color when there is no agent color', () => {
		expect(spriteStyle(null)).toEqual({ '--sprite-base': dark.orchestrator });
	});

	it.each([0, -1, 13, 1.5, Number.NaN])(
		'should fall back to the orchestrator color when the agent color is %s',
		(color: number) => {
			expect(spriteStyle(color)).toEqual({ '--sprite-base': dark.orchestrator });
		},
	);
});
