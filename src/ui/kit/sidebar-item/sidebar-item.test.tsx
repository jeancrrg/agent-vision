import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { BadgeState } from '../state-badge/state-badge';
import { SidebarItem } from './sidebar-item';

describe('SidebarItem', () => {
	it.each<[BadgeState, string]>([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Esperando agentes'],
		['neverCalled', 'Nunca chamado'],
	])(
		'should include name, action and state text in the accessible name when the state is %s',
		(state: BadgeState, text: string) => {
			render(<SidebarItem agentType="alpha" name="alpha" action="Lendo" state={state} />);

			const item: HTMLElement = screen.getByRole('button', { name: /alpha\s+Lendo/ });
			expect(item).toHaveAccessibleName(new RegExp(text));
			expect(screen.getByTitle(text).querySelector('svg')).toHaveAttribute(
				'aria-hidden',
				'true',
			);
		},
	);

	it('should render no state indicator when there is no state', () => {
		render(<SidebarItem agentType="alpha" name="alpha" action="Lendo" />);

		expect(screen.getByRole('button')).toHaveAccessibleName(/^alpha\s+Lendo$/);
	});

	it('should keep the full action as title when it is truncated visually', () => {
		const action: string = 'ação sintética '.repeat(30).trim();
		render(<SidebarItem agentType="alpha" name="alpha" action={action} />);

		expect(screen.getByTitle(action)).toHaveTextContent(action);
	});

	it('should mark the item as current only when selected', () => {
		const { rerender } = render(<SidebarItem agentType="alpha" name="alpha" action="a" />);
		expect(screen.getByRole('button')).not.toHaveAttribute('aria-current');

		rerender(<SidebarItem agentType="alpha" name="alpha" action="a" selected />);

		expect(screen.getByRole('button')).toHaveAttribute('aria-current', 'true');
	});

	it('should turn the avatar off when the agent has no signal', () => {
		render(<SidebarItem agentType="alpha" name="alpha" action="a" state="noSignal" />);

		expect(
			screen
				.getByRole('button')
				.querySelector<SVGElement>('svg[data-agent-color]')
				?.style.getPropertyValue('--sprite-base'),
		).toBe('var(--robot-metal)');
	});

	it('should render without a button or current mark when it is not interactive', () => {
		const { container } = render(
			<SidebarItem
				agentType="alpha"
				name="alpha"
				action="Na área de descanso"
				state="neverCalled"
				selected
				interactive={false}
			/>,
		);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(container.querySelector('[aria-current]')).not.toBeInTheDocument();
		expect(container).toHaveTextContent('alpha');
		expect(container).toHaveTextContent('Na área de descanso');
		expect(container).toHaveTextContent('Nunca chamado');
	});

	it('should call onClick when clicked and stay silent when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		const { rerender } = render(
			<SidebarItem agentType="alpha" name="alpha" action="a" onClick={onClick} />,
		);
		fireEvent.click(screen.getByRole('button'));
		expect(onClick).toHaveBeenCalledOnce();

		rerender(
			<SidebarItem agentType="alpha" name="alpha" action="a" disabled onClick={onClick} />,
		);
		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).toHaveBeenCalledOnce();
	});
});
