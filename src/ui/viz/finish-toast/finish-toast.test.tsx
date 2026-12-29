import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import { FinishToast } from './finish-toast';

function running(id: string, agentType: string): AgentCall {
	return { id, agentType, status: 'running', startedAt: '2026-01-01T10:00:00.000Z' };
}

function done(id: string, agentType: string, endedAt: string): AgentCall {
	return { ...running(id, agentType), status: 'done', endedAt };
}

function session(calls: AgentCall[], id: string = 's1'): Session {
	return {
		id,
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:04:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const alphaDone: AgentCall = done('a', 'alpha', '2026-01-01T10:01:30.000Z');
const betaDone: AgentCall = done('b', 'beta', '2026-01-01T10:02:10.000Z');
const both: Session = session([running('a', 'alpha'), running('b', 'beta')]);

type OnFocusLost = Mock<() => void>;

interface Shown {
	onFocusLost: OnFocusLost;
	update: (next: Session) => void;
}

function show(initial: Session): Shown {
	const onFocusLost: OnFocusLost = vi.fn<() => void>();
	const { rerender }: { rerender: (ui: React.ReactNode) => void } = render(
		<FinishToast session={initial} onFocusLost={onFocusLost} />,
	);
	return {
		onFocusLost,
		update: (next: Session): void =>
			rerender(<FinishToast session={next} onFocusLost={onFocusLost} />),
	};
}

const dismissButton = (): HTMLElement => screen.getByRole('button', { name: 'Dispensar aviso' });
const none = (): void => {
	expect(screen.queryByRole('status')).not.toBeInTheDocument();
};

describe('FinishToast', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('should show nothing on the first snapshot, even with finished calls', () => {
		show(session([alphaDone]));

		none();
	});

	it('should show nothing when the same finished calls arrive again', () => {
		const { update }: Shown = show(session([alphaDone]));

		update(session([alphaDone]));

		none();
	});

	it('should show nothing when a call starts or loses its signal', () => {
		const { update }: Shown = show(session([]));

		update(session([running('a', 'alpha')]));
		none();
		update(session([{ ...running('a', 'alpha'), status: 'no_signal' }]));
		none();
	});

	it('should show the agent and its duration when a call finishes', () => {
		const { update }: Shown = show(both);

		update(session([alphaDone, running('b', 'beta')]));

		expect(screen.getByRole('status')).toHaveTextContent('alpha');
		expect(screen.getByRole('status')).toHaveTextContent('Terminou em 1m30s');
	});

	it('should show only the most recent finish when several arrive together', () => {
		const { update }: Shown = show(both);

		update(session([alphaDone, betaDone]));

		expect(screen.getAllByRole('status')).toHaveLength(1);
		expect(screen.getByRole('status')).toHaveTextContent('beta');
		expect(screen.getByRole('status')).not.toHaveTextContent('alpha');
	});

	it('should stay silent for screen readers because the log already announces the finish', () => {
		const { update }: Shown = show(both);

		update(session([alphaDone, running('b', 'beta')]));

		expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'off');
	});

	it('should show nothing when the session changes to one with finished calls', () => {
		const { update }: Shown = show(both);

		update(session([alphaDone], 's2'));

		none();
	});

	it('should drop the current toast when the session changes', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));

		update(session([], 's2'));

		none();
	});

	it('should keep the toast when a later snapshot brings no new finish', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));

		update(session([alphaDone, running('b', 'beta')]));

		expect(screen.getByRole('status')).toHaveTextContent('alpha');
	});

	it('should go away by itself after five seconds', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));

		act(() => void vi.advanceTimersByTime(4999));
		expect(screen.getByRole('status')).toBeInTheDocument();
		act(() => void vi.advanceTimersByTime(1));

		none();
	});

	it('should restart the time when another call finishes', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));
		act(() => void vi.advanceTimersByTime(4000));

		update(session([alphaDone, betaDone]));
		act(() => void vi.advanceTimersByTime(4000));

		expect(screen.getByRole('status')).toHaveTextContent('beta');
	});

	it('should not move the focus when it is dismissed while unfocused', () => {
		const { update, onFocusLost }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));

		fireEvent.click(dismissButton());

		none();
		expect(onFocusLost).not.toHaveBeenCalled();
	});

	it('should hand the focus back when it is dismissed while focused', () => {
		const { update, onFocusLost }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));
		act(() => dismissButton().focus());

		fireEvent.click(dismissButton());

		none();
		expect(onFocusLost).toHaveBeenCalledOnce();
	});

	it('should keep the focus on the dismiss button when a newer toast replaces a focused one', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));
		act(() => dismissButton().focus());
		const previous: HTMLElement = dismissButton();

		update(session([alphaDone, betaDone]));

		expect(previous).not.toBeInTheDocument();
		expect(dismissButton()).toHaveFocus();
	});

	it('should not take the focus when a newer toast replaces an unfocused one', () => {
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));

		update(session([alphaDone, betaDone]));

		expect(document.body).toHaveFocus();
	});

	it('should not take the focus back when the user already left the toast', () => {
		const outside: HTMLButtonElement = document.createElement('button');
		document.body.append(outside);
		const { update }: Shown = show(both);
		update(session([alphaDone, running('b', 'beta')]));
		act(() => dismissButton().focus());
		act(() => outside.focus());

		update(session([alphaDone, betaDone]));

		expect(outside).toHaveFocus();
		outside.remove();
	});
});
