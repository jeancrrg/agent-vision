import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import { CallDetail } from './call-detail';

const NOW: Date = new Date('2026-01-01T10:05:00.000Z');

function call(overrides: Partial<AgentCall> = {}): AgentCall {
	return {
		id: 'c',
		agentType: 'alpha',
		callerId: null,
		startedAt: '2026-01-01T10:00:00.000Z',
		endedAt: '2026-01-01T10:01:00.000Z',
		status: 'done',
		...overrides,
	};
}

function show(value: AgentCall, onClose: () => void = (): void => undefined): HTMLElement {
	const session: Session = {
		id: 's1',
		startedAt: value.startedAt,
		lastEventAt: NOW.toISOString(),
		status: 'active',
		requests: [],
		calls: [value],
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
	render(
		<CallDetail
			ref={createRef<HTMLElement>()}
			session={session}
			call={value}
			now={NOW}
			onClose={onClose}
		/>,
	);
	return screen.getByRole('region', { name: /^Detalhes de ?alpha$/ });
}

const rows = (): (string | null)[] =>
	screen
		.queryAllByRole('term')
		.map((term: HTMLElement): string | null => term.parentElement!.textContent);

describe('CallDetail', () => {
	it('should show caller, description, state and each token category of a done call', () => {
		const detail: HTMLElement = show(
			call({
				description: 'Mapear o fluxo',
				tokens: { input: 5200, output: 3100, cacheRead: 28_400, cacheWrite: 900 },
			}),
		);

		expect(detail).toHaveTextContent('Chamado por Orquestrador');
		expect(detail).toHaveTextContent('Mapear o fluxo');
		expect(detail).toHaveTextContent('Concluído · 1m00s');
		expect(rows()).toEqual([
			'Tokens de entrada5,2 mil',
			'Tokens de saída3,1 mil',
			'Cache: leitura28,4 mil',
			'Cache: escrita900',
			'Total37,6 mil',
		]);
	});

	it('should say tokens are unavailable when a done call has none', () => {
		const detail: HTMLElement = show(call({ tokens: null }));

		expect(detail).toHaveTextContent('tokens indisponíveis');
		expect(rows()).toEqual([]);
	});

	it('should show no token information when the call is still running', () => {
		const detail: HTMLElement = show(call({ status: 'running', endedAt: undefined }));

		expect(detail).toHaveTextContent('Ativo · 05:00');
		expect(detail).not.toHaveTextContent('tokens indisponíveis');
		expect(rows()).toEqual([]);
	});

	it('should close when the close button is used', () => {
		const onClose: Mock<() => void> = vi.fn<() => void>();
		show(call(), onClose);

		fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes' }));

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('should close when Escape is pressed inside it and ignore other keys', () => {
		const onClose: Mock<() => void> = vi.fn<() => void>();
		const detail: HTMLElement = show(call(), onClose);

		fireEvent.keyDown(detail, { key: 'Enter' });
		expect(onClose).not.toHaveBeenCalled();

		fireEvent.keyDown(detail, { key: 'Escape' });
		expect(onClose).toHaveBeenCalledOnce();
	});
});
