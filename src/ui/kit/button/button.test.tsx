import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Button, IconButton } from './button';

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

	it('should expose the label as accessible name when rendered as IconButton', () => {
		render(<IconButton label="Fechar">x</IconButton>);

		expect(screen.getByRole('button', { name: 'Fechar' })).toHaveAttribute('title', 'Fechar');
	});
});
