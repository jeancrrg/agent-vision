import { fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session, SessionRequest } from '../../../domain/session';
import { formatTime } from '../../format';
import { CallSequence } from './call-sequence';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function at(second: number): string {
	return new Date(Date.parse('2026-01-01T10:00:00.000Z') + second * 1000).toISOString();
}

function call(id: string, start: number, overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id,
		agentType: 'alpha',
		callerId: null,
		requestId: 'r1',
		startedAt: at(start),
		status: 'running',
		...overrides,
	};
}

function session(calls: AgentCall[], requests?: SessionRequest[]): Session {
	return {
		id: 's1',
		startedAt: at(0),
		lastEventAt: at(200),
		status: 'active',
		requests: requests ?? [{ id: 'r1', time: at(1), auto: false }],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

function show(
	value: Session,
	onSelect: (id: string) => void = (): void => undefined,
	selectedId: string | null = null,
): void {
	render(
		<CallSequence
			ref={createRef<HTMLElement>()}
			session={value}
			now={NOW}
			selectedId={selectedId}
			onSelect={onSelect}
		/>,
	);
}

const callButtons = (): HTMLElement[] => screen.queryAllByRole('button');

describe('CallSequence', () => {
	it('should say no agent was called when the session has no calls', () => {
		show(session([], []));

		expect(screen.getByRole('region', { name: 'Sequência de chamadas' })).toBeVisible();
		expect(screen.getByText('Nenhum agente foi chamado nesta sessão.')).toBeVisible();
		expect(callButtons()).toEqual([]);
	});

	it('should group calls under the numbered request with its time', () => {
		show(
			session(
				[call('a', 10), call('b', 100, { requestId: 'r2' })],
				[
					{ id: 'r1', time: at(1), auto: false },
					{ id: 'r2', time: at(90), auto: false },
				],
			),
		);

		for (const [name, position] of [
			[`Pedido 1 · ${formatTime(at(1))}`, '1'],
			[`Pedido 2 · ${formatTime(at(90))}`, '2'],
		] as const) {
			const list: HTMLElement = screen.getByRole('list', { name });
			expect(within(list).getByRole('button')).toHaveTextContent(new RegExp(`^${position}`));
		}
	});

	it('should show agent, description, caller, state and duration of a finished call', () => {
		show(
			session([
				call('a', 10, {
					status: 'done',
					endedAt: at(118),
					description: 'Mapear o fluxo',
					tokens: { input: 38_600, output: 0, cacheRead: 0, cacheWrite: 0 },
				}),
			]),
		);

		const item: HTMLElement = screen.getByRole('button');
		expect(item).toHaveTextContent('alpha');
		expect(item).toHaveTextContent('Mapear o fluxo');
		expect(item).toHaveTextContent('Chamado por Orquestrador');
		expect(item).toHaveTextContent('Concluído · 1m48s');
		expect(item).toHaveTextContent('38,6 mil tokens');
	});

	it('should say tokens are unavailable when a finished call has no tokens', () => {
		show(session([call('a', 10, { status: 'done', endedAt: at(20), tokens: null })]));

		expect(screen.getByRole('button')).toHaveTextContent('tokens indisponíveis');
	});

	it('should show running time without tokens when the call is still running', () => {
		show(session([call('a', 10)]));

		const item: HTMLElement = screen.getByRole('button');
		expect(item).toHaveTextContent('Ativo · 04:50');
		expect(item).not.toHaveTextContent('tokens');
	});

	it('should show the lost state with icon and text when the call has no signal', () => {
		show(session([call('a', 10, { status: 'no_signal' })]));

		const item: HTMLElement = screen.getByRole('button');
		expect(item).toHaveTextContent('Sem sinal');
		expect(item.querySelector('svg')).toBeInTheDocument();
	});

	it('should show the time number of a repeated agent and mark nested calls', () => {
		show(
			session([
				call('a', 10, { status: 'done', endedAt: at(20) }),
				call('b', 30),
				call('c', 40, { agentType: 'beta', callerId: 'b' }),
			]),
		);

		const [first, second, nested] = callButtons();
		expect(first).not.toHaveTextContent('chamada');
		expect(second).toHaveTextContent('2ª chamada');
		expect(nested).toHaveTextContent('Chamado por alpha');
		expect(nested).toHaveTextContent('aninhada');
	});

	it('should say the caller is unknown when it cannot be identified', () => {
		show(session([call('a', 10, { callerId: undefined })]));

		expect(screen.getByRole('button')).toHaveTextContent('Chamador desconhecido');
		expect(screen.getByRole('button')).not.toHaveTextContent('Orquestrador');
	});

	it('should place parallel calls side by side with a visible mark', () => {
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]));

		const side: HTMLElement = screen.getByRole('list', { name: 'em paralelo' });
		expect(within(side).getAllByRole('button')).toHaveLength(2);
		expect(screen.getByText('em paralelo')).toBeVisible();
	});

	it('should show no parallel mark when calls run one after the other', () => {
		show(
			session([
				call('a', 10, { status: 'done', endedAt: at(20) }),
				call('b', 30, { agentType: 'beta' }),
			]),
		);

		expect(screen.queryByText('em paralelo')).not.toBeInTheDocument();
	});

	it('should keep start order when another call starts between two parallel calls', () => {
		show(
			session([
				call('a', 10),
				call('nested', 11, { agentType: 'gamma', callerId: 'a' }),
				call('b', 12, { agentType: 'beta' }),
			]),
		);

		expect(
			callButtons().map((item: HTMLElement): string => item.getAttribute('data-call-id')!),
		).toEqual(['a', 'nested', 'b']);
		callButtons().forEach((item: HTMLElement, index: number) => {
			expect(item).toHaveTextContent(new RegExp(`^${index + 1}`));
		});
		expect(screen.getAllByRole('list', { name: 'em paralelo' })).toHaveLength(2);
	});

	it('should label an automatic request discreetly and say when it has no calls', () => {
		show(session([], [{ id: 'auto', time: at(5), auto: true }]));

		const title: HTMLElement = screen.getByRole('heading', {
			name: `automático · ${formatTime(at(5))}`,
		});
		expect(title.closest('li')).toHaveTextContent('Nenhuma chamada.');
		expect(screen.queryByText(/^Pedido/)).not.toBeInTheDocument();
	});

	it('should name an unidentified request group when the request is unknown', () => {
		show(session([call('a', 10, { requestId: undefined })], []));

		expect(
			screen.getByRole('list', { name: `Pedido não identificado · ${formatTime(at(10))}` }),
		).toBeVisible();
	});

	it('should report the chosen call and mark the selected one', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]), onSelect, 'a');
		const [first, second] = callButtons();

		fireEvent.click(second!);

		expect(onSelect).toHaveBeenCalledWith('b');
		expect(first).toHaveAttribute('aria-pressed', 'true');
		expect(second).toHaveAttribute('aria-pressed', 'false');
	});
});
