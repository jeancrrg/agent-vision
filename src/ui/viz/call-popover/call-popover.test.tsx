import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import { CallPopover } from './call-popover';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function call(overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id: 'a',
		agentType: 'alpha',
		callerId: null,
		description: 'Montar a tela',
		status: 'running',
		startedAt: '2026-01-01T10:00:00.000Z',
		...overrides,
	};
}

function session(calls: AgentCall[]): Session {
	return {
		id: 's1',
		startedAt: '2026-01-01T10:00:00.000Z',
		lastEventAt: '2026-01-01T10:04:00.000Z',
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

type OnClose = Mock<() => void>;

interface Shown {
	onClose: OnClose;
	trigger: HTMLButtonElement;
	unmount: () => void;
}

function show(shownCall: AgentCall): Shown {
	const trigger: HTMLButtonElement = document.createElement('button');
	trigger.dataset['callId'] = shownCall.id;
	document.body.append(trigger);
	const onClose: OnClose = vi.fn<() => void>();
	const { unmount }: { unmount: () => void } = render(
		<CallPopover
			session={session([shownCall])}
			call={shownCall}
			now={NOW}
			findTrigger={(id: string): HTMLElement | null => (id === shownCall.id ? trigger : null)}
			onClose={onClose}
		/>,
	);
	return { onClose, trigger, unmount };
}

const dialog = (): HTMLElement => screen.getByRole('dialog', { name: /alpha/ });

describe('CallPopover', () => {
	afterEach(() => {
		for (const element of document.querySelectorAll('body > button')) element.remove();
	});

	it('should open a modal dialog named after the agent with the focus on its close button', () => {
		show(call());

		expect(dialog()).toHaveAttribute('aria-modal', 'true');
		expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
	});

	it('should show caller, description and running time when the call is active', () => {
		show(call());

		expect(dialog()).toHaveTextContent('Chamado por Orquestrador');
		expect(dialog()).toHaveTextContent('Montar a tela');
		expect(dialog()).toHaveTextContent('Ativo · 05:00');
		expect(dialog()).not.toHaveTextContent('tokens indisponíveis');
	});

	it('should show the token breakdown when the done call has tokens', () => {
		show(
			call({
				status: 'done',
				endedAt: '2026-01-01T10:01:30.000Z',
				tokens: { input: 8200, output: 500, cacheRead: 1000, cacheWrite: 300 },
			}),
		);

		expect(dialog()).toHaveTextContent('Concluído · 1m30s');
		expect(dialog()).toHaveTextContent('Tokens de entrada8,2 mil');
		expect(dialog()).toHaveTextContent('Tokens de saída500');
		expect(dialog()).toHaveTextContent('Cache: leitura1,0 mil');
		expect(dialog()).toHaveTextContent('Cache: escrita300');
		expect(dialog()).toHaveTextContent('Total10,0 mil');
	});

	it('should say tokens are unavailable when a done call has none', () => {
		show(call({ status: 'done', endedAt: '2026-01-01T10:01:30.000Z' }));

		expect(dialog()).toHaveTextContent('tokens indisponíveis');
	});

	it('should show the lost state as text and no token note when the call has no signal', () => {
		show(call({ status: 'no_signal' }));

		expect(dialog()).toHaveTextContent('Sem sinal');
		expect(dialog()).not.toHaveTextContent('tokens indisponíveis');
	});

	it('should ask to close when Escape is pressed', () => {
		const { onClose }: Shown = show(call());

		fireEvent.keyDown(dialog(), { key: 'Escape' });

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('should ask to close when the close button is used', () => {
		const { onClose }: Shown = show(call());

		fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('should ask to close when the pointer goes down outside', () => {
		const { onClose }: Shown = show(call());

		fireEvent.pointerDown(document.body);

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('should stay open when the pointer goes down inside it or on a call item', () => {
		const { onClose, trigger }: Shown = show(call());

		fireEvent.pointerDown(dialog());
		fireEvent.pointerDown(trigger);

		expect(onClose).not.toHaveBeenCalled();
	});

	it('should return the focus to the trigger when it goes away', () => {
		const { trigger, unmount }: Shown = show(call());
		expect(trigger).not.toHaveFocus();

		unmount();

		expect(trigger).toHaveFocus();
	});

	it('should stop listening to keys and pointer when it goes away', () => {
		const { onClose, unmount }: Shown = show(call());
		unmount();

		fireEvent.keyDown(document.body, { key: 'Escape' });
		fireEvent.pointerDown(document.body);

		expect(onClose).not.toHaveBeenCalled();
	});

	it('should ignore Escape that belongs to another open modal dialog', () => {
		const { onClose }: Shown = show(call());
		const other: HTMLDialogElement = document.createElement('dialog');
		other.setAttribute('open', '');
		document.body.append(other);

		fireEvent.keyDown(other, { key: 'Escape' });
		other.remove();

		expect(onClose).not.toHaveBeenCalled();
	});
});
