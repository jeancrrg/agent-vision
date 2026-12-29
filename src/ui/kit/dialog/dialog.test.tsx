import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import { Button } from '../button/button';
import { Dialog } from './dialog';

describe('Dialog', () => {
	const proto: HTMLDialogElement = HTMLDialogElement.prototype;
	beforeAll(() => {
		proto.showModal = function (this: HTMLDialogElement) {
			this.open = true;
		};
		proto.close = function (this: HTMLDialogElement) {
			this.open = false;
			this.dispatchEvent(new Event('close'));
		};
	});

	function Harness(): React.JSX.Element {
		const [open, setOpen] = useState(false);
		return (
			<>
				<Button onClick={() => setOpen(true)}>Abrir</Button>
				<Dialog open={open} title="Confirmar" onClose={() => setOpen(false)}>
					corpo
				</Dialog>
			</>
		);
	}

	it('should open as a titled modal and close when the close button is clicked', () => {
		const showModal: Mock<() => void> = vi.spyOn(proto, 'showModal');
		render(<Harness />);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

		expect(showModal).toHaveBeenCalledOnce();
		expect(screen.getByRole('dialog', { name: 'Confirmar' })).toHaveTextContent('corpo');

		fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('should not expose an alertdialog nor a description when the role is the default', () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby');
	});

	it('should open as a titled alertdialog described by its content when the role is alertdialog', () => {
		render(
			<Dialog role="alertdialog" open title="Remover" onClose={vi.fn()}>
				Nada será apagado.
			</Dialog>,
		);

		const dialog: HTMLElement = screen.getByRole('alertdialog', { name: 'Remover' });
		expect(dialog).toHaveAccessibleDescription('Nada será apagado.');
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it.each(['Escape', 'Enter', 'a'])('should not interfere with the %s key', (key: string) => {
		render(
			<Dialog open title="Confirmar" onClose={vi.fn()}>
				corpo
			</Dialog>,
		);

		expect(fireEvent.keyDown(screen.getByRole('button', { name: 'Fechar' }), { key })).toBe(
			true,
		);
	});

	it('should keep Tab inside the dialog in both directions', () => {
		render(
			<>
				<button type="button">fora</button>
				<Dialog open title="Confirmar" onClose={vi.fn()} actions={<Button>Último</Button>}>
					corpo
				</Dialog>
			</>,
		);
		const first: HTMLElement = screen.getByRole('button', { name: 'Fechar' });
		const last: HTMLElement = screen.getByRole('button', { name: 'Último' });

		last.focus();
		expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
		expect(first).toHaveFocus();

		expect(fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })).toBe(false);
		expect(last).toHaveFocus();
	});

	it('should close when the cancel event is fired by Esc', () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

		fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});
});
