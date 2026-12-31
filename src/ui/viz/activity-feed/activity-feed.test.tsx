import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { AgentCall, Session } from '../../../domain/session';
import { ActivityFeed } from './activity-feed';

const at = (minute: number, second: number = 0): string =>
	new Date(2026, 0, 2, 14, minute, second).toISOString();

function session(calls: AgentCall[]): Session {
	return {
		id: 's1',
		startedAt: at(0),
		lastEventAt: at(9),
		status: 'active',
		requests: [],
		calls,
		tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	};
}

const alpha: AgentCall = {
	id: 'a',
	agentType: 'alpha',
	callerId: null,
	description: 'Montar a tela',
	status: 'done',
	startedAt: at(1),
	endedAt: at(2, 30),
};

const beta: AgentCall = {
	id: 'b',
	agentType: 'beta',
	callerId: 'a',
	status: 'running',
	startedAt: at(2),
};

function show(
	calls: AgentCall[],
	selectedId: string | null = null,
	onSelect: (id: string) => void = (): void => undefined,
): HTMLElement {
	render(<ActivityFeed session={session(calls)} selectedId={selectedId} onSelect={onSelect} />);
	return screen.getByRole('region', { name: 'Feed de atividade' });
}

describe('ActivityFeed', () => {
	it('should list starts and finishes with the most recent first', () => {
		show([alpha, beta]);

		const items: HTMLElement[] = within(
			screen.getByRole('list', { name: 'Atividade' }),
		).getAllByRole('button');
		expect(items.map((item: HTMLElement): string | null => item.textContent)).toEqual([
			'14:02:30 alpha Terminou em 1m30s',
			'14:02:00 beta Chamado por alpha',
			'14:01:00 alpha Chamado por Orquestrador · Montar a tela',
		]);
	});

	it('should say the caller is unknown when the call has no caller', () => {
		show([{ ...beta, callerId: undefined }]);

		expect(screen.getByRole('button', { name: /beta/ })).toHaveTextContent(
			'Chamador desconhecido',
		);
	});

	it('should not report a finish when the call lost its signal', () => {
		show([{ ...beta, status: 'no_signal' }]);

		expect(screen.getAllByRole('listitem')).toHaveLength(1);
		expect(screen.queryByText(/Terminou/)).not.toBeInTheDocument();
	});

	it('should show an empty message when the session has no calls', () => {
		show([]);

		expect(screen.getByText('Nenhuma atividade nesta sessão.')).toBeVisible();
		expect(screen.queryByRole('list')).not.toBeInTheDocument();
	});

	it('should report the call when a row is chosen', () => {
		const onSelect: Mock<(id: string) => void> = vi.fn<(id: string) => void>();
		show([beta], null, onSelect);

		fireEvent.click(screen.getByRole('button', { name: /beta/ }));

		expect(onSelect).toHaveBeenCalledExactlyOnceWith('b');
	});

	it('should mark every row of the selected call, and only them, as current', () => {
		show([alpha, beta], 'a');

		for (const item of screen.getAllByRole('button', {
			name: /alpha (Terminou|Chamado por orq)/,
		}))
			expect(item).toHaveAttribute('aria-current', 'true');
		expect(screen.getByRole('button', { name: /beta/ })).not.toHaveAttribute('aria-current');
	});

	it('should hide the rows and offer to expand when collapsed', () => {
		const region: HTMLElement = show([beta]);
		const collapse: HTMLElement = within(region).getByRole('button', { name: 'Recolher' });
		expect(collapse).toHaveAttribute('aria-expanded', 'true');

		fireEvent.click(collapse);

		const expand: HTMLElement = within(region).getByRole('button', { name: 'Expandir' });
		expect(expand).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('button', { name: /beta/ })).not.toBeInTheDocument();

		fireEvent.click(expand);

		expect(screen.getByRole('button', { name: /beta/ })).toBeVisible();
	});

	it('should point the toggle at the content it controls', () => {
		const region: HTMLElement = show([beta]);

		const id: string | null = within(region)
			.getByRole('button', { name: 'Recolher' })
			.getAttribute('aria-controls');
		expect(document.getElementById(id ?? '')).toContainElement(
			screen.getByRole('button', { name: /beta/ }),
		);
	});

	it('should not be a live region so announcements are not duplicated', () => {
		const region: HTMLElement = show([alpha, beta]);

		expect(region.querySelector('[aria-live], [role="log"], [role="status"]')).toBeNull();
		expect(region).not.toHaveAttribute('aria-live');
	});
});
