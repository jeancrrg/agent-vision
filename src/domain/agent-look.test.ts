import { describe, expect, it } from 'vitest';
import { agentLook, type AgentLook } from './agent-look';

const names: string[] = Array.from(
	{ length: 200 },
	(_: unknown, index: number): string => `agent-${index}`,
);

describe('agentLook', () => {
	it('should give the same look when the name is the same', () => {
		expect(agentLook('qa-engineer-agent')).toEqual(agentLook('qa-engineer-agent'));
	});

	it('should keep the color between 1 and 12 and use every color, antenna and visor', () => {
		const looks: AgentLook[] = names.map(agentLook);

		expect(new Set(looks.map(({ color }: AgentLook): number => color))).toEqual(
			new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
		);
		expect(new Set(looks.map(({ antenna }: AgentLook): string => antenna))).toEqual(
			new Set(['single', 'double', 'box']),
		);
		expect(new Set(looks.map(({ visor }: AgentLook): string => visor))).toEqual(
			new Set(['screen', 'band', 'lenses']),
		);
	});

	it('should still give a valid look when the name is empty', () => {
		expect(agentLook('').color).toBeGreaterThanOrEqual(1);
		expect(agentLook('').color).toBeLessThanOrEqual(12);
	});
});
