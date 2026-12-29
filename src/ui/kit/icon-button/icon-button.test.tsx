import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { CloseIcon } from '../icons/icons';
import { IconButton } from './icon-button';
import styles from './icon-button.module.css';

describe('IconButton', () => {
	it('should expose the label as accessible name and title with no visible text', () => {
		render(
			<IconButton label="Fechar">
				<CloseIcon />
			</IconButton>,
		);

		const button: HTMLElement = screen.getByRole('button', { name: 'Fechar' });
		expect(button).toHaveAttribute('aria-label', 'Fechar');
		expect(button).toHaveAttribute('title', 'Fechar');
		expect(button).toHaveAttribute('type', 'button');
		expect(button).toHaveTextContent('');
		expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
	});

	it('should call onClick when clicked', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(
			<IconButton label="Fechar" onClick={onClick}>
				<CloseIcon />
			</IconButton>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(onClick).toHaveBeenCalledOnce();
	});

	it('should be disabled natively and not call onClick when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(
			<IconButton label="Fechar" disabled onClick={onClick}>
				<CloseIcon />
			</IconButton>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).not.toHaveBeenCalled();
	});

	it.each([
		['xs', 'size28'],
		['sm', 'size32'],
		['md', 'size36'],
	] as const)(
		'should apply only the %s size class when that size is given',
		(size: 'xs' | 'sm' | 'md', expected: 'size28' | 'size32' | 'size36') => {
			render(
				<IconButton label="Fechar" size={size}>
					<CloseIcon />
				</IconButton>,
			);

			for (const candidate of ['size28', 'size32', 'size36'] as const) {
				expect(screen.getByRole('button').classList.contains(styles[candidate] ?? '')).toBe(
					candidate === expected,
				);
			}
		},
	);

	it.each(['secondary', 'ghost'] as const)(
		'should apply only the %s variant class when that variant is given',
		(variant: 'secondary' | 'ghost') => {
			render(
				<IconButton label="Fechar" variant={variant}>
					<CloseIcon />
				</IconButton>,
			);

			for (const candidate of ['secondary', 'ghost'] as const) {
				expect(screen.getByRole('button').classList.contains(styles[candidate] ?? '')).toBe(
					candidate === variant,
				);
			}
		},
	);
});
