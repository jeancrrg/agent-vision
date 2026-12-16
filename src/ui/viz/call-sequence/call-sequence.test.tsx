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
		expect(item).toHaveTextContent('Mapear o fluxo · via orquestrador');
		expect(item).toHaveTextContent(/Concluído\s+1m48s/);
		expect(item).toHaveTextContent('38,6 mil tokens');
	});

	it('should say tokens are unavailable when a finished call has no tokens', () => {
		show(session([call('a', 10, { status: 'done', endedAt: at(20), tokens: null })]));

		expect(screen.getByRole('button')).toHaveTextContent('tokens indisponíveis');
	});

	it('should show running time without tokens when the call is still running', () => {
		show(session([call('a', 10)]));

		const item: HTMLElement = screen.getByRole('button');
		expect(item).toHaveTextContent(/Ativo\s+04:50/);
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
		expect(nested).toHaveTextContent('via alpha');
		expect(nested).toHaveTextContent('aninhada');
	});

	it('should say the caller is unknown when it cannot be identified', () => {
		show(session([call('a', 10, { callerId: undefined })]));

		expect(screen.getByRole('button')).toHaveTextContent('Chamador desconhecido');
		expect(screen.getByRole('button')).not.toHaveTextContent('orquestrador');
	});

	it('should stack parallel calls one per row when they start together', () => {
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]));

		const list: HTMLElement = screen.getByRole('list', { name: /^Pedido 1/ });
		const rows: HTMLElement[] = within(list).getAllByRole('listitem');
		expect(rows).toHaveLength(2);
		rows.forEach((row: HTMLElement, index: number) => {
			expect(row.parentElement).toBe(list);
			expect(within(row).getByRole('button')).toHaveAttribute(
				'data-call-id',
				['a', 'b'][index],
			);
		});
		expect(screen.queryByRole('list', { name: 'em paralelo' })).not.toBeInTheDocument();
	});

	it('should show the parallel tag inside each call of the group when calls start together', () => {
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]));

		const tags: HTMLElement[] = screen.getAllByText('em paralelo');
		expect(tags).toHaveLength(2);
		callButtons().forEach((item: HTMLElement, index: number) => {
			expect(item).toContainElement(tags[index]!);
			expect(tags[index]).toBeVisible();
		});
	});

	it('should include the parallel tag in the button accessible name only when the call is parallel', () => {
		show(
			session([
				call('a', 10),
				call('b', 11, { agentType: 'beta' }),
				call('nested', 12, { agentType: 'gamma', callerId: 'a' }),
			]),
		);

		expect(
			screen
				.getAllByRole('button', { name: /em paralelo/ })
				.map((item: HTMLElement): string | null => item.getAttribute('data-call-id')),
		).toEqual(['a', 'b']);
	});

	it('should not tag a call as parallel when the overlapping call has no signal', () => {
		show(session([call('a', 10, { status: 'no_signal' }), call('b', 11)]));

		expect(screen.queryByText('em paralelo')).not.toBeInTheDocument();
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

	it('should keep start order and tag both calls when another call starts between two parallel calls', () => {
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
		const [first, nested, last] = callButtons();
		expect(first).toHaveTextContent('em paralelo');
		expect(nested).not.toHaveTextContent('em paralelo');
		expect(last).toHaveTextContent('em paralelo');
		expect(screen.queryByRole('list', { name: 'em paralelo' })).not.toBeInTheDocument();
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

	it('should show only the caller when the call has no description', () => {
		show(session([call('a', 10)]));

		expect(screen.getByTitle('via orquestrador')).toBeVisible();
	});

	it('should show the number of calls of each request in its header', () => {
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]));

		expect(screen.getByRole('heading', { name: /^Pedido 1/ }).parentElement).toHaveTextContent(
			'2 chamadas',
		);
	});

	it('should report the chosen call and mark the selected one', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show(session([call('a', 10), call('b', 11, { agentType: 'beta' })]), onSelect, 'a');
		const [first, second] = callButtons();

		fireEvent.click(second!);

		expect(onSelect).toHaveBeenCalledWith('b');
		expect(first).toHaveAttribute('aria-current', 'true');
		expect(second).not.toHaveAttribute('aria-current');
	});
});
