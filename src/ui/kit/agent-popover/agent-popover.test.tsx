import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef, useRef, useState, type RefObject } from 'react';
import { beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import { Dialog } from '../dialog/dialog';
import type { BadgeState } from '../state-badge/state-badge';
import { AgentPopover } from './agent-popover';

function Harness(): React.JSX.Element {
	const triggerRef: RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState<boolean>(false);
	const [close] = useState<() => void>(() => (): void => setOpen(false));
	return (
		<>
			<button type="button" ref={triggerRef} onClick={() => setOpen(true)}>
				gatilho
			</button>
			<AgentPopover
				open={open}
				triggerRef={triggerRef}
				agentType="alpha"
				name="alpha"
				meta="sonnet"
				state="active"
				onClose={close}
			/>
		</>
	);
}

function openFromTrigger(): void {
	const trigger: HTMLElement = screen.getByRole('button', { name: 'gatilho' });
	act((): void => trigger.focus());
	fireEvent.click(trigger);
}

function focused(): Element {
	const element: Element | null = document.activeElement;
	if (!element) throw new Error('no focused element');
	return element;
}

const base: {
	open: boolean;
	agentType: string;
	name: string;
	meta: string;
	state: BadgeState;
} = { open: true, agentType: 'alpha', name: 'alpha', meta: 'sonnet', state: 'active' };

describe('AgentPopover', () => {
	it('should render nothing when closed', () => {
		render(<Harness />);

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('should open as a modal dialog named after the agent with focus on the close button', () => {
		render(<Harness />);

		openFromTrigger();

		const popover: HTMLElement = screen.getByRole('dialog', { name: 'Detalhes de alpha' });
		expect(popover).toHaveAttribute('aria-modal', 'true');
		expect(within(popover).getByRole('button', { name: 'Fechar' })).toHaveFocus();
	});

	it('should close on Esc and give focus back to the trigger', () => {
		render(<Harness />);
		openFromTrigger();

		fireEvent.keyDown(focused(), { key: 'Escape' });

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'gatilho' })).toHaveFocus();
	});

	it('should close on the close button and give focus back to the trigger', () => {
		render(<Harness />);
		openFromTrigger();

		fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'gatilho' })).toHaveFocus();
	});

	it.each([false, true])('should keep focus inside on Tab when shift is %s', (shift: boolean) => {
		render(<Harness />);
		openFromTrigger();
		const close: HTMLElement = screen.getByRole('button', { name: 'Fechar' });

		expect(fireEvent.keyDown(close, { key: 'Tab', shiftKey: shift })).toBe(false);
		expect(close).toHaveFocus();
	});

	it('should pull focus back inside when Tab is pressed from outside', () => {
		render(<Harness />);
		openFromTrigger();
		const trigger: HTMLElement = screen.getByRole('button', { name: 'gatilho' });
		act((): void => trigger.focus());

		fireEvent.keyDown(trigger, { key: 'Tab' });

		expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
	});

	it('should stop listening to keys after it closes', () => {
		render(<Harness />);
		openFromTrigger();
		fireEvent.keyDown(focused(), { key: 'Escape' });

		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
		expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(true);
	});

	it.each<[BadgeState, string]>([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Esperando agentes'],
		['neverCalled', 'Nunca chamado'],
	])('should show icon and text when the state is %s', (state: BadgeState, text: string) => {
		render(
			<AgentPopover
				{...base}
				state={state}
				triggerRef={createRef<HTMLElement>()}
				onClose={vi.fn()}
			/>,
		);

		expect(screen.getByText(text)).toBeVisible();
		expect(screen.getByText(text).parentElement?.querySelector('svg')).toBeInTheDocument();
	});

	it('should display meta, description, custom state label and the token rows with the total', () => {
		render(
			<AgentPopover
				{...base}
				description="Revisar o módulo"
				state="done"
				stateLabel="Concluída"
				tokens={{ input: 100, output: 200, cacheRead: 300, cacheWrite: 50 }}
				triggerRef={createRef<HTMLElement>()}
				onClose={vi.fn()}
			/>,
		);

		expect(screen.getByText('sonnet')).toBeVisible();
		expect(screen.getByText('Revisar o módulo')).toBeVisible();
		expect(screen.getByText('Concluída')).toBeVisible();
		expect(
			screen.getAllByRole('definition').map((row: HTMLElement) => row.textContent),
		).toEqual(['100', '200', '300', '50', '650']);
		expect(screen.getAllByRole('term')).toHaveLength(5);
	});

	it('should display the note when one is given', () => {
		render(
			<AgentPopover
				{...base}
				state="done"
				note="tokens indisponíveis"
				triggerRef={createRef<HTMLElement>()}
				onClose={vi.fn()}
			/>,
		);

		expect(screen.getByText('tokens indisponíveis')).toBeVisible();
	});

	it.each<[BadgeState, boolean]>([
		['noSignal', true],
		['active', false],
		['done', false],
	])(
		'should draw the avatar off according to the state %s',
		(state: BadgeState, off: boolean) => {
			render(
				<AgentPopover
					{...base}
					state={state}
					triggerRef={createRef<HTMLElement>()}
					onClose={vi.fn()}
				/>,
			);

			expect(
				screen
					.getByRole('dialog')
					.querySelector<SVGElement>('svg[data-agent-color]')
					?.style.getPropertyValue('--sprite-base') === 'var(--robot-metal)',
			).toBe(off);
		},
	);

	it.each([null, undefined])(
		'should display no token table nor description when they are %s',
		(missing: null | undefined) => {
			render(
				<AgentPopover
					{...base}
					description={missing}
					tokens={missing}
					triggerRef={createRef<HTMLElement>()}
					onClose={vi.fn()}
				/>,
			);

			expect(screen.queryByRole('term')).not.toBeInTheDocument();
			expect(screen.queryByRole('definition')).not.toBeInTheDocument();
			expect(screen.getByRole('dialog').querySelector('p')).not.toBeInTheDocument();
		},
	);
});

describe('AgentPopover when the trigger changes while open', () => {
	function twoTriggers(): [HTMLButtonElement, HTMLButtonElement] {
		const first: HTMLButtonElement = document.createElement('button');
		const second: HTMLButtonElement = document.createElement('button');
		document.body.append(first, second);
		return [first, second];
	}

	it('should give focus back to the new trigger when another ref object is passed', () => {
		const [first, second] = twoTriggers();
		try {
			const firstRef: RefObject<HTMLElement | null> = { current: first };
			const secondRef: RefObject<HTMLElement | null> = { current: second };
			const { rerender } = render(
				<AgentPopover {...base} triggerRef={firstRef} onClose={vi.fn()} />,
			);

			rerender(<AgentPopover {...base} triggerRef={secondRef} onClose={vi.fn()} />);
			expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();

			rerender(
				<AgentPopover {...base} open={false} triggerRef={secondRef} onClose={vi.fn()} />,
			);

			expect(second).toHaveFocus();
		} finally {
			first.remove();
			second.remove();
		}
	});

	it('should give focus back to the current trigger when the same ref is pointed at another element', () => {
		const [first, second] = twoTriggers();
		try {
			const triggerRef: RefObject<HTMLElement | null> = { current: first };
			const { rerender } = render(
				<AgentPopover {...base} triggerRef={triggerRef} onClose={vi.fn()} />,
			);

			triggerRef.current = second;
			rerender(
				<AgentPopover {...base} name="beta" triggerRef={triggerRef} onClose={vi.fn()} />,
			);
			rerender(
				<AgentPopover {...base} open={false} triggerRef={triggerRef} onClose={vi.fn()} />,
			);

			expect(second).toHaveFocus();
		} finally {
			first.remove();
			second.remove();
		}
	});
});

describe('AgentPopover under a modal dialog', () => {
	beforeAll(() => {
		const proto: HTMLDialogElement = HTMLDialogElement.prototype;
		proto.showModal = function (this: HTMLDialogElement) {
			this.open = true;
		};
		proto.close = function (this: HTMLDialogElement) {
			this.open = false;
			this.dispatchEvent(new Event('close'));
		};
	});

	function show(onClose: () => void): HTMLElement {
		render(
			<>
				<AgentPopover {...base} triggerRef={createRef<HTMLElement>()} onClose={onClose} />
				<Dialog
					role="alertdialog"
					open
					title="Confirmar"
					onClose={vi.fn()}
					actions={
						<>
							<button type="button">Cancelar</button>
							<button type="button">Confirmar</button>
						</>
					}
				>
					corpo
				</Dialog>
			</>,
		);
		const cancel: HTMLElement = screen.getByRole('button', { name: 'Cancelar' });
		act((): void => cancel.focus());
		return cancel;
	}

	it('should leave Esc to the dialog opened on top', () => {
		const onClose: Mock<() => void> = vi.fn();
		const cancel: HTMLElement = show(onClose);

		const notPrevented: boolean = fireEvent.keyDown(cancel, { key: 'Escape' });

		expect(onClose).not.toHaveBeenCalled();
		expect(notPrevented).toBe(true);
	});

	it('should leave Tab to the dialog opened on top', () => {
		const cancel: HTMLElement = show(vi.fn());

		const notPrevented: boolean = fireEvent.keyDown(cancel, { key: 'Tab' });

		expect(notPrevented).toBe(true);
		expect(cancel).toHaveFocus();
	});
});
