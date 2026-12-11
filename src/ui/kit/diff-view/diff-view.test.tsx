import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DiffView } from './diff-view';

describe('DiffView', () => {
	it('should mark added and removed lines with sign and text and leave context lines unmarked', () => {
		render(
			<DiffView
				label="Mudanças"
				lines={[
					{ kind: 'context', text: '{' },
					{ kind: 'removed', text: 'antiga' },
					{ kind: 'added', text: 'nova' },
				]}
			/>,
		);

		const region: HTMLElement = screen.getByRole('region', { name: 'Mudanças' });
		const [context, removed, added] = within(region).getAllByRole('listitem');
		expect(context?.textContent).toBe('{');
		expect(removed?.textContent).toBe('-Linha removida: antiga');
		expect(added?.textContent).toBe('+Linha adicionada: nova');
		expect(region).toHaveAttribute('tabindex', '0');
		expect(screen.getByText('1 linha adicionada, 1 linha removida')).toBeVisible();
	});
});
