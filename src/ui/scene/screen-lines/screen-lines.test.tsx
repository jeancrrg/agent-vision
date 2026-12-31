import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dark } from '../../tokens/tokens';
import type { Actor, Pose, Spot } from '../office-plan';
import { ScreenLines } from './screen-lines';

function actor(agentType: string, spot: Spot, pose: Pose, x: number, y: number): Actor {
	return { agentType, spot, pose, x, y, state: 'running', lost: false, color: 3 };
}

const left: Actor = actor('a', 'visitor', 'seated', 386, 115);
const right: Actor = actor('b', 'visitor', 'seated', 450, 115);

function screensOf(actors: readonly Actor[], scale: number = 1): HTMLElement[] {
	const { container } = render(<ScreenLines actors={actors} scale={scale} />);
	return [...container.children] as HTMLElement[];
}

describe('ScreenLines', () => {
	it.each([1, 2])(
		'should type golden lines on the orchestrator monitor when a robot sits at its desk, at %i',
		(scale: number) => {
			const [screen, ...others] = screensOf([left], scale);

			expect(others).toEqual([]);
			expect(screen).toHaveStyle({
				left: `${380 * scale}px`,
				top: `${68 * scale}px`,
				width: `${22 * scale}px`,
				height: `${13 * scale}px`,
			});
			expect(screen?.style.getPropertyValue('--sprite-base')).toBe(dark.orchestrator);
			expect(screen?.children).toHaveLength(6);
		},
	);

	it.each<[string, Actor[]]>([
		['the office is empty', []],
		['a robot walks past the chairs', [actor('a', 'walking', 'standing', 386, 133)]],
		['a robot waits in line', [actor('a', 'queue', 'standing', 355, 146)]],
		['a robot rests', [actor('a', 'rest', 'standing', 410, 196)]],
		['a robot lost the signal', [actor('a', 'charging', 'off', 365, 303)]],
	])('should draw no lines at all when %s', (_case: string, actors: Actor[]) => {
		expect(screensOf(actors)).toEqual([]);
	});

	it('should keep one orchestrator screen until both chairs are empty', () => {
		const { container, rerender } = render(<ScreenLines actors={[left, right]} scale={1} />);
		expect(container.children).toHaveLength(1);
		const screen: Element | null = container.firstElementChild;

		rerender(<ScreenLines actors={[right]} scale={1} />);
		expect(container.firstElementChild).toBe(screen);

		rerender(<ScreenLines actors={[]} scale={1} />);
		expect(container.children).toHaveLength(0);
	});

	it('should type on the bay monitor in the agent color only once the robot sits there', () => {
		const walking: Actor = actor('a', 'walking', 'standing', 50, 106);
		const { container, rerender } = render(<ScreenLines actors={[walking]} scale={1} />);
		expect(container.children).toHaveLength(0);

		rerender(<ScreenLines actors={[actor('a', 'bay', 'seated', 50, 72)]} scale={1} />);

		const screen: HTMLElement = container.firstElementChild as HTMLElement;
		expect(screen).toHaveStyle({ left: '51px', top: '49px' });
		expect(screen.style.getPropertyValue('--sprite-base')).toBe(dark.a3);
	});
});
