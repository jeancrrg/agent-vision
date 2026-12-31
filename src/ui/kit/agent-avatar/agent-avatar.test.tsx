import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { agentLook } from '../../../domain/agent-look';
import { spriteStyle } from '../../assets/robot-sprite';
import { AgentAvatar, type AgentColor } from './agent-avatar';
import styles from './agent-avatar.module.css';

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

	it.each<AgentColor>([1, 7, 12])(
		'should use color %i instead of the derived one when a color is given',
		(color: AgentColor) => {
			const avatar: SVGElement = svgOf(
				<AgentAvatar agentType="alpha" color={color} size="md" />,
			);

			expect(avatar).toHaveAttribute('data-agent-color', String(color));
			expect(avatar.style.getPropertyValue('--sprite-base')).toBe(
				spriteStyle(color)['--sprite-base'],
			);
		},
	);

	it('should stay gold when a color is given to the orchestrator', () => {
		expect(svgOf(<AgentAvatar agentType={null} color={3} size="md" />)).toHaveAttribute(
			'data-agent-color',
			'gold',
		);
	});

	it.each(Array.from({ length: 12 }, (_: unknown, index: number): number => index))(
		'should draw the whole head %i inside its own 20px window when that variant is given',
		(variant: number) => {
			const avatar: SVGElement = svgOf(
				<AgentAvatar agentType="alpha" variant={variant} size="md" />,
			);

			expect(avatar).toHaveAttribute('viewBox', `${variant * 22 + 1} 0 20 20`);
			const paths: SVGPathElement[] = [...avatar.querySelectorAll('path')];
			expect(paths.length).toBeGreaterThan(3);
			for (const path of paths) {
				for (const rect of (path.getAttribute('d') ?? '').matchAll(/M(\d+) /g)) {
					expect(Math.floor(Number(rect[1]) / 22)).toBe(variant);
				}
			}
		},
	);

	it('should wrap around the available heads when the variant is out of range', () => {
		expect(svgOf(<AgentAvatar agentType="alpha" variant={13} size="md" />)).toHaveAttribute(
			'viewBox',
			'23 0 20 20',
		);
	});

	it.each(['sm', 'md', 'lg'] as const)(
		'should apply only the %s size class when that size is given',
		(size: 'sm' | 'md' | 'lg') => {
			const avatar: SVGElement = svgOf(<AgentAvatar agentType="alpha" size={size} />);

			for (const candidate of ['sm', 'md', 'lg'] as const) {
				expect(avatar.classList.contains(styles[candidate] ?? '')).toBe(candidate === size);
			}
		},
	);

	it('should use the gray base and the off class when the agent is off', () => {
		const avatar: SVGElement = svgOf(<AgentAvatar agentType="alpha" size="md" off />);

		expect(avatar.style.getPropertyValue('--sprite-base')).toBe('var(--robot-metal)');
		expect(avatar).toHaveClass(styles.off ?? '');
	});

	it('should not be off by default', () => {
		expect(svgOf(<AgentAvatar agentType="alpha" size="md" />)).not.toHaveClass(
			styles.off ?? '',
		);
	});

	it.each([
		['alpha', false, 'alpha'],
		['alpha', true, 'alpha, sem sinal'],
		[null, false, 'Orquestrador'],
	])(
		'should be an image named for %s with off %s when labelled',
		(agentType: string | null, off: boolean, name: string) => {
			render(<AgentAvatar agentType={agentType} size="md" off={off} labelled />);

			const avatar: HTMLElement = screen.getByRole('img', { name });
			expect(avatar).not.toHaveAttribute('aria-hidden');
		},
	);

	it('should not be exposed as an image when not labelled', () => {
		render(<AgentAvatar agentType="alpha" size="md" />);

		expect(screen.queryByRole('img')).not.toBeInTheDocument();
	});

	it('should draw the same robot when the agent name is the same', () => {
		const first: string = svgOf(<AgentAvatar agentType="beta" size="sm" />).innerHTML;
		const second: string = svgOf(<AgentAvatar agentType="beta" size="sm" />).innerHTML;

		expect(first).toBe(second);
		expect(first).not.toBe('');
	});
});
