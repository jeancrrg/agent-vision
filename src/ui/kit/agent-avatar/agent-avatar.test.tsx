import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { AgentAvatar } from './agent-avatar';

const svgOf = (element: React.JSX.Element): SVGElement => {
	const { container } = render(element);
	return container.querySelector('svg')!;
};

describe('AgentAvatar', () => {
	it('should be decorative and carry the color derived from the agent name', () => {
		const avatar: SVGElement = svgOf(<AgentAvatar agentType="alpha" size="md" />);

		expect(avatar).toHaveAttribute('aria-hidden', 'true');
		expect(avatar).toHaveAttribute('data-agent-color', String(agentLook('alpha').color));
	});

	it('should use the gold color when it represents the orchestrator', () => {
		expect(svgOf(<AgentAvatar agentType={null} size="md" />)).toHaveAttribute(
			'data-agent-color',
			'gold',
		);
	});

	it.each(['alpha', 'beta', 'gamma', null])(
		'should carry the sprite base color when the agent is %s',
		(agentType: string | null) => {
			const avatar: SVGElement = svgOf(<AgentAvatar agentType={agentType} size="md" />);

			expect(avatar.style.getPropertyValue('--sprite-base')).toBe(
				spriteStyle(agentType === null ? null : agentLook(agentType).color)[
					'--sprite-base'
				],
			);
			expect(avatar.style.getPropertyValue('--sprite-base')).toMatch(/^#[0-9A-F]{6}$/);
		},
	);

	it('should draw the same robot when the agent name is the same', () => {
		const first: string = svgOf(<AgentAvatar agentType="beta" size="sm" />).innerHTML;
		const second: string = svgOf(<AgentAvatar agentType="beta" size="sm" />).innerHTML;

		expect(first).toBe(second);
		expect(first).not.toBe('');
	});
});
