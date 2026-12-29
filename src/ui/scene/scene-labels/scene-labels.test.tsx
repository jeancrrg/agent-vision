import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { agentLook } from '../../../domain/agent-look';
import type { RosterState } from '../../../domain/team-roster';
import { texts } from '../../texts';
import { dark } from '../../tokens/tokens';
import type { Actor, Pose } from '../office-plan';
import { SceneLabels } from './scene-labels';

const poses: Readonly<Record<RosterState, Pose>> = {
	running: 'seated',
	no_signal: 'off',
	done: 'standing',
	never_called: 'standing',
};

function actor(agentType: string, state: RosterState, lost: boolean = false): Actor {
	return { agentType, state, lost, pose: poses[state], x: 157, y: 176 };
}

function labelFor(name: string): HTMLElement {
	const group: HTMLElement | null = screen.getByText(name, { exact: true }).parentElement;
	if (!group) throw new Error(`no label for ${name}`);
	return group;
}

describe('SceneLabels', () => {
	it('should name the orchestrator without any state tag', () => {
		render(<SceneLabels actors={[]} scale={1} />);

		const label: HTMLElement = labelFor(texts.live.orchestrator);
		expect(label).toHaveTextContent(texts.live.orchestrator);
		expect(label.querySelectorAll('svg')).toHaveLength(0);
	});

	it('should color the orchestrator name with the orchestrator token', () => {
		render(<SceneLabels actors={[]} scale={1} />);

		expect(
			screen.getByText(texts.live.orchestrator).style.getPropertyValue('--sprite-base'),
		).toBe(dark.orchestrator);
	});

	it.each(['alpha', 'beta', 'gamma'])(
		'should color the name of %s with the color of the agent',
		(name: string) => {
			const palette: Readonly<Record<string, string>> = dark;
			render(<SceneLabels actors={[actor(name, 'done')]} scale={1} />);

			expect(screen.getByText(name).style.getPropertyValue('--sprite-base')).toBe(
				palette[`a${agentLook(name).color}`],
			);
		},
	);

	it.each<[RosterState, string]>([
		['running', 'ativo'],
		['done', 'concluído'],
		['no_signal', 'sem sinal'],
		['never_called', 'nunca'],
	])(
		'should show an icon and the text of the state when the agent is %s',
		(state: RosterState, text: string) => {
			render(<SceneLabels actors={[actor('alpha', state)]} scale={1} />);

			const tag: HTMLElement = screen.getByText(text, { exact: true });
			expect(labelFor('alpha')).toContainElement(tag);
			expect(tag.querySelectorAll('svg')).toHaveLength(1);
		},
	);

	it('should use a different icon for each state', () => {
		const states: readonly RosterState[] = ['running', 'done', 'no_signal', 'never_called'];
		const icons: string[] = states.map((state: RosterState): string => {
			const { container, unmount } = render(
				<SceneLabels actors={[actor('alpha', state)]} scale={1} />,
			);
			const markup: string = container.querySelector('svg')?.innerHTML ?? '';
			unmount();
			return markup;
		});

		expect(icons).not.toContain('');
		expect(new Set(icons).size).toBe(4);
	});

	it('should show both active and no signal when a running agent has a lost call', () => {
		render(<SceneLabels actors={[actor('alpha', 'running', true)]} scale={1} />);

		const label: HTMLElement = labelFor('alpha');
		expect(label).toContainElement(screen.getByText('ativo', { exact: true }));
		expect(label).toContainElement(screen.getByText('sem sinal', { exact: true }));
	});

	it('should show no signal only once when the agent state is already no signal', () => {
		render(<SceneLabels actors={[actor('alpha', 'no_signal', true)]} scale={1} />);

		expect(screen.getAllByText('sem sinal', { exact: true })).toHaveLength(1);
	});

	it('should not show no signal when the running agent has no lost call', () => {
		render(<SceneLabels actors={[actor('alpha', 'running')]} scale={1} />);

		expect(screen.queryByText('sem sinal')).not.toBeInTheDocument();
	});

	it('should position the name and the tags in screen pixels', () => {
		render(<SceneLabels actors={[actor('alpha', 'running')]} scale={2} />);

		expect(screen.getByText('alpha')).toHaveStyle({ top: '425px', left: '313px' });
		expect(screen.getByText('ativo')).toHaveStyle({
			top: '334px',
			left: '305px',
			width: '58px',
		});
	});

	it('should remove the label of an agent when it is no longer drawn', () => {
		const { rerender } = render(<SceneLabels actors={[actor('alpha', 'running')]} scale={1} />);

		rerender(<SceneLabels actors={[]} scale={1} />);

		expect(screen.queryByText('alpha')).not.toBeInTheDocument();
		expect(screen.queryByText('ativo')).not.toBeInTheDocument();
	});

	it('should render the agent name as text when it contains markup', () => {
		const name: string = '<img src=x>';
		const { container } = render(<SceneLabels actors={[actor(name, 'done')]} scale={1} />);

		expect(screen.getByText(name)).toBeInTheDocument();
		expect(container.querySelector('img')).toBeNull();
	});
});
