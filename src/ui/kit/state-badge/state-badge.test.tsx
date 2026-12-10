import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StateBadge } from './state-badge';

describe('US-04: badge de estado (RNF21)', () => {
	it.each([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Aguardando'],
		['neverCalled', 'Nunca chamado'],
	] as const)(
		'estado %s mostra ícone e o texto %s',
		(
			state: 'active' | 'done' | 'noSignal' | 'idle' | 'neverCalled',
			label: 'Ativo' | 'Concluído' | 'Sem sinal' | 'Aguardando' | 'Nunca chamado',
		) => {
			const { container } = render(<StateBadge state={state} />);

			expect(screen.getByText(label)).toBeVisible();
			expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
		},
	);

	it('aceita outro texto, sem perder o ícone', () => {
		const { container } = render(<StateBadge state="done" label="Concluída" />);

		expect(screen.getByText('Concluída')).toBeVisible();
		expect(container.querySelector('svg')).toBeInTheDocument();
	});
});
