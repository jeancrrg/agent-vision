import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Toast } from './toast';

const advance = (ms: number): void => {
	act((): void => {
		vi.advanceTimersByTime(ms);
	});
};

const toast = (): HTMLElement => screen.getByRole('status');
const close = (): HTMLElement => screen.getByRole('button', { name: 'Dispensar aviso' });
const focusClose = (): void => act((): void => close().focus());
const focusOutside = (): void =>
	act((): void => screen.getByRole('button', { name: 'fora' }).focus());

function show(): Mock<() => void> {
	const onDismiss: Mock<() => void> = vi.fn();
	render(
		<>
			<Toast
				agentType="alpha"
				name="alpha"
				reason="terminou a tarefa"
				onDismiss={onDismiss}
			/>
			<button type="button">fora</button>
		</>,
	);
	return onDismiss;
}

describe('Toast', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should announce ding, agent name and reason as a status', () => {
		show();

		expect(toast()).toHaveTextContent(/ding!\s+alpha\s*terminou a tarefa/);
	});

	it('should keep the default live behavior of a status when it is not silent', () => {
		show();

		expect(toast()).not.toHaveAttribute('aria-live');
	});

	it('should turn its live region off when it is silent', () => {
		render(<Toast silent agentType="alpha" name="alpha" reason="r" onDismiss={vi.fn()} />);

		expect(toast()).toHaveAttribute('aria-live', 'off');
	});

	it('should dismiss after exactly 5 seconds', () => {
		const onDismiss: Mock<() => void> = show();

		advance(4999);
		expect(onDismiss).not.toHaveBeenCalled();
		advance(1);

		expect(onDismiss).toHaveBeenCalledOnce();
	});

	it('should dismiss at once when the close button is clicked', () => {
		const onDismiss: Mock<() => void> = show();

		fireEvent.click(close());

		expect(onDismiss).toHaveBeenCalledOnce();
	});

	it('should pause while hovered and resume with the remaining time', () => {
		const onDismiss: Mock<() => void> = show();

		advance(3000);
		fireEvent.pointerEnter(toast());
		advance(60_000);
		expect(onDismiss).not.toHaveBeenCalled();

		fireEvent.pointerLeave(toast());
		advance(1999);
		expect(onDismiss).not.toHaveBeenCalled();
		advance(1);

		expect(onDismiss).toHaveBeenCalledOnce();
	});

	it('should pause while focused and resume with the remaining time when focus leaves', () => {
		const onDismiss: Mock<() => void> = show();

		advance(1000);
		focusClose();
		advance(60_000);
		expect(onDismiss).not.toHaveBeenCalled();

		focusOutside();
		advance(3999);
		expect(onDismiss).not.toHaveBeenCalled();
		advance(1);

		expect(onDismiss).toHaveBeenCalledOnce();
	});

	it('should stay paused when focus moves between elements inside the toast', () => {
		const onDismiss: Mock<() => void> = show();

		focusClose();
		fireEvent.blur(close(), { relatedTarget: toast() });
		advance(60_000);

		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('should stay paused when the pointer leaves but focus remains', () => {
		const onDismiss: Mock<() => void> = show();

		fireEvent.pointerEnter(toast());
		focusClose();
		fireEvent.pointerLeave(toast());
		advance(60_000);

		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('should stay paused when focus leaves but the pointer is still over it', () => {
		const onDismiss: Mock<() => void> = show();

		focusClose();
		fireEvent.pointerEnter(toast());
		focusOutside();
		advance(60_000);

		expect(onDismiss).not.toHaveBeenCalled();
	});

	it('should accumulate the elapsed time across several pauses', () => {
		const onDismiss: Mock<() => void> = show();

		for (let round: number = 0; round < 4; round += 1) {
			advance(1200);
			fireEvent.pointerEnter(toast());
			advance(10_000);
			fireEvent.pointerLeave(toast());
		}
		advance(199);
		expect(onDismiss).not.toHaveBeenCalled();
		advance(1);

		expect(onDismiss).toHaveBeenCalledOnce();
	});

	it('should not restart the countdown when the parent passes a new callback', () => {
		const first: Mock<() => void> = vi.fn();
		const second: Mock<() => void> = vi.fn();
		const { rerender } = render(
			<Toast agentType="alpha" name="alpha" reason="r" onDismiss={first} />,
		);

		advance(4000);
		rerender(<Toast agentType="alpha" name="alpha" reason="r" onDismiss={second} />);
		advance(1000);

		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	it('should not dismiss after being unmounted', () => {
		const onDismiss: Mock<() => void> = vi.fn();
		const { unmount } = render(
			<Toast agentType="alpha" name="alpha" reason="r" onDismiss={onDismiss} />,
		);

		unmount();
		advance(60_000);

		expect(onDismiss).not.toHaveBeenCalled();
	});
});
