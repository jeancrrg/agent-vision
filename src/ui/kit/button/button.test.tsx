import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Button } from './button';
import styles from './button.module.css';

describe('Button', () => {
	it('should default to type="button" and call onClick when clicked', () => {
		const onClick: Mock<(...args: unknown[]) => unknown> = vi.fn();
		render(<Button onClick={onClick}>Salvar</Button>);

		const button: HTMLElement = screen.getByRole('button', { name: 'Salvar' });
		fireEvent.click(button);

		expect(button).toHaveAttribute('type', 'button');
		expect(onClick).toHaveBeenCalledOnce();
	});

	it('should not call onClick when disabled', () => {
		const onClick: Mock<(...args: unknown[]) => unknown> = vi.fn();
		render(
			<Button disabled onClick={onClick}>
				Salvar
			</Button>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(onClick).not.toHaveBeenCalled();
	});

	it('should be disabled natively when disabled', () => {
		render(<Button disabled>Salvar</Button>);

		expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
	});

	it.each(['primary', 'secondary', 'ghost', 'danger'] as const)(
		'should apply only its own variant class when variant is %s',
		(variant: 'primary' | 'secondary' | 'ghost' | 'danger') => {
			render(<Button variant={variant}>Salvar</Button>);

			const button: HTMLElement = screen.getByRole('button', { name: 'Salvar' });
			for (const candidate of ['primary', 'secondary', 'ghost', 'danger'] as const) {
				expect(button.classList.contains(styles[candidate] ?? '')).toBe(
					candidate === variant,
				);
			}
		},
	);

	it('should be secondary and 36px by default', () => {
		render(<Button>Salvar</Button>);

		const button: HTMLElement = screen.getByRole('button', { name: 'Salvar' });
		expect(button).toHaveClass(styles.secondary ?? '', styles.size36 ?? '');
	});

	it.each([
		['2xs', 'size26'],
		['xs', 'size30'],
		['sm', 'size32'],
		['md', 'size36'],
		['lg', 'size44'],
		['xl', 'size48'],
	] as const)(
		'should apply only the %s height class when that size is given',
		(
			size: '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl',
			expected: 'size26' | 'size30' | 'size32' | 'size36' | 'size44' | 'size48',
		) => {
			render(<Button size={size}>Salvar</Button>);

			const button: HTMLElement = screen.getByRole('button', { name: 'Salvar' });
			for (const candidate of [
				'size26',
				'size30',
				'size32',
				'size36',
				'size44',
				'size48',
			] as const) {
				expect(button.classList.contains(styles[candidate] ?? '')).toBe(
					candidate === expected,
				);
			}
		},
	);
});
