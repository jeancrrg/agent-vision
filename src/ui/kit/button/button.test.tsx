import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Button, IconButton } from './button';

describe('US-04: botão', () => {
	it('é type="button" por padrão e dispara o clique', () => {
		const onClick: Mock<(...args: unknown[]) => unknown> = vi.fn();
		render(<Button onClick={onClick}>Salvar</Button>);

		const button: HTMLElement = screen.getByRole('button', { name: 'Salvar' });
		fireEvent.click(button);

		expect(button).toHaveAttribute('type', 'button');
		expect(onClick).toHaveBeenCalledOnce();
	});

	it('desabilitado não dispara', () => {
		const onClick: Mock<(...args: unknown[]) => unknown> = vi.fn();
		render(
			<Button disabled onClick={onClick}>
				Salvar
			</Button>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(onClick).not.toHaveBeenCalled();
	});

	it('botão-ícone exige nome acessível', () => {
		render(<IconButton label="Fechar">x</IconButton>);

		expect(screen.getByRole('button', { name: 'Fechar' })).toHaveAttribute('title', 'Fechar');
	});
});
