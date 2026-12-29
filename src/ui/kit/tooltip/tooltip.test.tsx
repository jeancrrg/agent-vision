import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import { Dialog } from '../dialog/dialog';
import { Tooltip } from './tooltip';

type Trigger = { 'aria-describedby': string | undefined };

function example(disabled: boolean = false): React.JSX.Element {
	return (
		<Tooltip label="Explicação" disabled={disabled}>
			{(trigger: Trigger): React.JSX.Element => (
				<button type="button" {...trigger}>
					alvo
				</button>
			)}
		</Tooltip>
	);
}

const target = (): HTMLElement => screen.getByRole('button', { name: 'alvo' });
const anchor = (): HTMLElement => {
	const parent: HTMLElement | null = target().parentElement;
	if (!parent) throw new Error('anchor');
	return parent;
};
const tooltip = (): HTMLElement | null => screen.queryByRole('tooltip');
const focus = (): void => act((): void => target().focus());
const blur = (): void => act((): void => target().blur());

describe('Tooltip', () => {
	it('should stay closed and add no description at rest', () => {
		render(example());

		expect(tooltip()).not.toBeInTheDocument();
		expect(target()).not.toHaveAttribute('aria-describedby');
	});

	it('should open on hover, describe the trigger and close when the pointer leaves', () => {
		render(example());

		fireEvent.pointerEnter(anchor());
		expect(tooltip()).toHaveTextContent('Explicação');
		expect(target()).toHaveAccessibleDescription('Explicação');

		fireEvent.pointerLeave(anchor());
		expect(tooltip()).not.toBeInTheDocument();
		expect(target()).not.toHaveAttribute('aria-describedby');
	});

	it('should open on focus and close on blur', () => {
		render(example());

		focus();
		expect(tooltip()).toHaveTextContent('Explicação');

		blur();
		expect(tooltip()).not.toBeInTheDocument();
	});

	it('should stay open when the pointer leaves but the trigger keeps focus', () => {
		render(example());

		focus();
		fireEvent.pointerEnter(anchor());
		fireEvent.pointerLeave(anchor());

		expect(tooltip()).toBeInTheDocument();
	});

	it('should close on Esc without moving focus', () => {
		render(example());
		focus();

		fireEvent.keyDown(target(), { key: 'Escape' });

		expect(tooltip()).not.toBeInTheDocument();
		expect(target()).toHaveFocus();
	});

	it('should open again after Esc when focus returns', () => {
		render(example());
		focus();
		fireEvent.keyDown(target(), { key: 'Escape' });

		blur();
		focus();

		expect(tooltip()).toBeInTheDocument();
	});

	it('should open again after Esc when the pointer enters', () => {
		render(example());
		fireEvent.pointerEnter(anchor());
		fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(tooltip()).not.toBeInTheDocument();

		fireEvent.pointerLeave(anchor());
		fireEvent.pointerEnter(anchor());

		expect(tooltip()).toBeInTheDocument();
	});

	it.each(['Tab', 'Enter', 'a'])('should ignore the %s key while open', (key: string) => {
		render(example());
		focus();

		expect(fireEvent.keyDown(target(), { key })).toBe(true);
		expect(tooltip()).toBeInTheDocument();
	});

	it('should never open when disabled', () => {
		render(example(true));

		fireEvent.pointerEnter(anchor());
		focus();

		expect(tooltip()).not.toBeInTheDocument();
	});

	it('should not touch Esc while closed', () => {
		render(example());

		expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
	});
});

describe('Tooltip inside a dialog', () => {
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

	it('should consume the first Esc before it reaches the dialog and release the next one', () => {
		const reached: Mock<() => void> = vi.fn();
		render(
			<Dialog open title="Confirmar" onClose={vi.fn()}>
				{example()}
			</Dialog>,
		);
		const dialog: HTMLElement = screen.getByRole('dialog');
		dialog.addEventListener('keydown', reached);
		focus();
		expect(tooltip()).toBeInTheDocument();

		expect(fireEvent.keyDown(target(), { key: 'Escape' })).toBe(false);
		expect(reached).not.toHaveBeenCalled();
		expect(tooltip()).not.toBeInTheDocument();
		expect(dialog).toHaveAttribute('open');

		expect(fireEvent.keyDown(target(), { key: 'Escape' })).toBe(true);
		expect(reached).toHaveBeenCalledOnce();
	});
});
