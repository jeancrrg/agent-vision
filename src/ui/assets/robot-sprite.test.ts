import { describe, expect, it } from 'vitest';
import type { AgentAntenna, AgentVisor } from '../../domain/agent-look';
import { dark } from '../tokens/tokens';
import { partVariable, robotSprite, spriteStyle, type SpritePart } from './robot-sprite';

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

const variables: Readonly<Record<SpritePart, string>> = {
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

describe('partVariable', () => {
	it.each(Object.entries(variables) as [SpritePart, string][])(
		'should resolve to the right custom property when the part is %s',
		(part: SpritePart, variable: string) => {
			expect(partVariable(part)).toBe(variable);
		},
	);

	const antennas: readonly AgentAntenna[] = ['single', 'double', 'box'];
	const visors: readonly AgentVisor[] = ['screen', 'band', 'lenses'];

	it.each(
		antennas.flatMap((antenna: AgentAntenna): [AgentAntenna, AgentVisor][] =>
			visors.map((visor: AgentVisor): [AgentAntenna, AgentVisor] => [antenna, visor]),
		),
	)(
		'should resolve every layer when the robot has %s antenna and %s visor',
		(antenna: AgentAntenna, visor: AgentVisor) => {
			const parts: SpritePart[] = robotSprite(antenna, visor).map(
				({ part }: { part: SpritePart }): SpritePart => part,
			);
			expect(parts.length).toBeGreaterThan(0);
			for (const part of parts) expect(partVariable(part)).toBe(variables[part]);
		},
	);
});
