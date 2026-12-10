import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Table } from './table';

describe('US-04: tabela', () => {
	it('tem legenda, cabeçalhos de coluna e linhas', () => {
		render(
			<Table
				caption="Sessões"
				columns={[
					{
						key: 'name',
						header: 'Nome',
						render: (row: { id: string; name: string; calls: number }) => row.name,
					},
					{
						key: 'calls',
						header: 'Chamadas',
						render: (row: { id: string; name: string; calls: number }) => row.calls,
					},
				]}
				rows={[{ id: '1', name: 'alpha', calls: 5 }]}
				rowKey={(row: { id: string; name: string; calls: number }) => row.id}
			/>,
		);

		const table: HTMLElement = screen.getByRole('table', { name: 'Sessões' });
		expect(
			within(table)
				.getAllByRole('columnheader')
				.map((th: HTMLElement) => th.textContent),
		).toEqual(['Nome', 'Chamadas']);
		expect(within(table).getByRole('cell', { name: 'alpha' })).toBeInTheDocument();
	});
});
