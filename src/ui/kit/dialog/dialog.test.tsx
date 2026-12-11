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

	it('should close when the cancel event is fired by Esc', () => {
		render(<Harness />);
		fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

		fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});
});
