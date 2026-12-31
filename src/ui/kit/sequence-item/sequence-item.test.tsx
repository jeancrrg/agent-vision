import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { BadgeState } from '../state-badge/state-badge';
import { SequenceItem } from './sequence-item';

describe('SequenceItem', () => {
	it.each<[BadgeState, string]>([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Esperando agentes'],
		['neverCalled', 'Nunca chamado'],
	])(
		'should show the icon and the text when the state is %s and there is no time',
		(state: BadgeState, text: string) => {
			render(<SequenceItem agentType="alpha" position="1" name="alpha" state={state} />);

			expect(screen.getByText(text)).toBeVisible();
			expect(screen.getByTitle(text).querySelector('svg')).toHaveAttribute(
				'aria-hidden',
				'true',
			);
		},
	);

	it('should name the button with position, agent, state, time, description and tags', () => {
		render(
			<SequenceItem
				agentType="alpha"
				position="2"
				name="alpha"
				state="done"
				time="1m 12s"
				description="Revisar o módulo"
				tags={['em paralelo', 'aninhada']}
			/>,
		);

		const item: HTMLElement = screen.getByRole('button');
		for (const part of [
			'2',
			'alpha',
			'Concluído',
			'1m 12s',
			'Revisar o módulo',
			'em paralelo',
			'aninhada',
		]) {
			expect(item).toHaveAccessibleName(expect.stringContaining(part));
		}
		expect(screen.getByText('1m 12s')).toBeVisible();
	});

	it('should keep the full description as title when it is truncated visually', () => {
		const description: string = 'descrição sintética '.repeat(30).trim();
		render(
			<SequenceItem
				agentType="alpha"
				position="1"
				name="alpha"
				state="active"
				description={description}
			/>,
		);

		expect(screen.getByTitle(description)).toHaveTextContent(description);
	});

	it('should color the name with the chosen agent color', () => {
		render(
			<SequenceItem agentType="alpha" color={11} position="1" name="alpha" state="active" />,
		);

		expect(screen.getByText('alpha')).toHaveAttribute('data-agent-color', '11');
	});

	it('should mark the item as current only when selected', () => {
		const { rerender } = render(
			<SequenceItem agentType="alpha" position="1" name="alpha" state="active" />,
		);
		expect(screen.getByRole('button')).not.toHaveAttribute('aria-current');

		rerender(
			<SequenceItem agentType="alpha" position="1" name="alpha" state="active" selected />,
		);

		expect(screen.getByRole('button')).toHaveAttribute('aria-current', 'true');
	});

	it('should call onClick when clicked and stay silent when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		const { rerender } = render(
			<SequenceItem
				agentType="alpha"
				position="1"
				name="alpha"
				state="idle"
				onClick={onClick}
			/>,
		);
		fireEvent.click(screen.getByRole('button'));
		expect(onClick).toHaveBeenCalledOnce();

		rerender(
			<SequenceItem
				agentType="alpha"
				position="1"
				name="alpha"
				state="idle"
				disabled
				onClick={onClick}
			/>,
		);
		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).toHaveBeenCalledOnce();
	});
});
