import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SidebarGroup } from './sidebar-group';

describe('SidebarGroup', () => {
	it('should group its items under the visible label', () => {
		render(
			<SidebarGroup label="Ativos">
				<button type="button">alpha</button>
			</SidebarGroup>,
		);

		const group: HTMLElement = screen.getByRole('group', { name: 'Ativos' });
		expect(within(group).getByRole('button', { name: 'alpha' })).toBeInTheDocument();
		expect(screen.getByText('Ativos')).toBeVisible();
	});

	it('should give each group its own label when several are rendered', () => {
		render(
			<>
				<SidebarGroup label="Ativos">
					<button type="button">alpha</button>
				</SidebarGroup>
				<SidebarGroup label="Concluídos">
					<button type="button">beta</button>
				</SidebarGroup>
			</>,
		);

		expect(
			within(screen.getByRole('group', { name: 'Concluídos' })).getByRole('button'),
		).toHaveTextContent('beta');
	});
});
