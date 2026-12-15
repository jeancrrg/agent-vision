import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import buttonStyles from '../button/button.module.css';
import { EmptyState } from './empty-state';
import styles from './empty-state.module.css';

describe('EmptyState', () => {
	it('should display art, title, text and one primary action inside a named region', () => {
		render(
			<EmptyState
				art={<img alt="" data-testid="art" />}
				title="Nada por aqui"
				text="Texto sintético"
				action={{ label: 'Começar', onClick: vi.fn() }}
			/>,
		);

		const region: HTMLElement = screen.getByRole('region', { name: 'Nada por aqui' });
		expect(
			within(region).getByRole('heading', { level: 2, name: 'Nada por aqui' }),
		).toBeVisible();
		expect(within(region).getByText('Texto sintético')).toBeVisible();
		expect(within(region).getByTestId('art')).toBeInTheDocument();
		expect(within(region).getAllByRole('button')).toHaveLength(1);
		expect(within(region).getByRole('button', { name: 'Começar' })).toHaveClass(
			buttonStyles.primary ?? '',
		);
	});

	it('should call the action when clicked', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(<EmptyState art={null} title="t" text="x" action={{ label: 'Começar', onClick }} />);

		fireEvent.click(screen.getByRole('button'));

		expect(onClick).toHaveBeenCalledOnce();
	});

	it('should disable the action natively when the action is disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(
			<EmptyState
				art={null}
				title="t"
				text="x"
				action={{ label: 'Começar', onClick, disabled: true }}
			/>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).not.toHaveBeenCalled();
	});

	it.each(['default', 'cell'] as const)(
		'should apply only the %s size class when that size is given',
		(size: 'default' | 'cell') => {
			render(
				<EmptyState
					art={null}
					title="t"
					text="x"
					size={size}
					action={{ label: 'a', onClick: vi.fn() }}
				/>,
			);

			for (const candidate of ['default', 'cell'] as const) {
				expect(screen.getByRole('region').classList.contains(styles[candidate] ?? '')).toBe(
					candidate === size,
				);
			}
		},
	);
});
