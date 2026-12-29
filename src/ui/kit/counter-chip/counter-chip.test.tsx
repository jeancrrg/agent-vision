import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { CheckIcon } from '../icons/icons';
import type { BadgeState } from '../state-badge/state-badge';
import { CounterChip } from './counter-chip';
import styles from './counter-chip.module.css';

describe('CounterChip', () => {
	it('should show icon, count and text and use them as accessible name', () => {
		render(<CounterChip state="done" icon={<CheckIcon />} count={3} label="concluídos" />);

		const chip: HTMLElement = screen.getByRole('button', { name: '3 concluídos' });
		expect(chip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
		expect(chip).toHaveAttribute('type', 'button');
	});

	it('should display a zero count', () => {
		render(<CounterChip state="active" icon={<CheckIcon />} count={0} label="ativos" />);

		expect(screen.getByRole('button', { name: '0 ativos' })).toBeVisible();
	});

	it.each([
		[false, 'false'],
		[true, 'true'],
	])('should expose aria-pressed %s as %s', (selected: boolean, pressed: string) => {
		render(
			<CounterChip
				state="done"
				icon={<CheckIcon />}
				count={1}
				label="concluído"
				selected={selected}
			/>,
		);

		expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', pressed);
	});

	it.each<BadgeState>(['active', 'done', 'noSignal', 'idle', 'neverCalled'])(
		'should carry the color class of its own state when the state is %s',
		(state: BadgeState) => {
			render(<CounterChip state={state} icon={<CheckIcon />} count={1} label="itens" />);

			expect(styles[state]).toBeTruthy();
			expect(screen.getByRole('button')).toHaveClass(styles[state] ?? '');
		},
	);

	it('should render plain text without a button when it is not interactive', () => {
		render(<CounterChip interactive={false} count={8} label="chamadas" />);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(screen.getByText('8').parentElement).toHaveTextContent('8 chamadas');
		expect(screen.getByText('8').parentElement).not.toHaveAttribute('aria-pressed');
	});

	it('should use the neutral color and no state color when no state is given', () => {
		render(<CounterChip count="12,3 mil" label="tokens" />);

		const chip: HTMLElement = screen.getByRole('button', { name: '12,3 mil tokens' });
		expect(chip).toHaveClass(styles.neutral ?? '');
		for (const state of ['active', 'done', 'noSignal', 'idle', 'neverCalled'] as const) {
			expect(chip).not.toHaveClass(styles[state] ?? '');
		}
	});

	it('should call onClick when clicked and stay silent when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		const { rerender } = render(
			<CounterChip state="idle" icon={<CheckIcon />} count={1} label="x" onClick={onClick} />,
		);
		fireEvent.click(screen.getByRole('button'));
		expect(onClick).toHaveBeenCalledOnce();

		rerender(
			<CounterChip
				state="idle"
				icon={<CheckIcon />}
				count={1}
				label="x"
				disabled
				onClick={onClick}
			/>,
		);
		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).toHaveBeenCalledOnce();
	});
});
