import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StateBadge } from './state-badge';

describe('StateBadge', () => {
	it.each([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Aguardando'],
		['neverCalled', 'Nunca chamado'],
	] as const)(
		'should show an icon and the text when state is %s with label %s',
		(
			state: 'active' | 'done' | 'noSignal' | 'idle' | 'neverCalled',
			label: 'Ativo' | 'Concluído' | 'Sem sinal' | 'Aguardando' | 'Nunca chamado',
		) => {
			const { container } = render(<StateBadge state={state} />);

			expect(screen.getByText(label)).toBeVisible();
			expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
		},
	);

	it('should keep the text available and expose it as a tooltip when only the icon is shown', () => {
		const { container } = render(<StateBadge state="noSignal" variant="icon" />);

		expect(container.firstChild).toHaveAttribute('title', 'Sem sinal');
		expect(screen.getByText('Sem sinal')).toBeInTheDocument();
	});

	it('should show icon and text without a tooltip when the variant is plain', () => {
		const { container } = render(<StateBadge state="noSignal" variant="plain" />);

		expect(container.firstChild).not.toHaveAttribute('title');
		expect(screen.getByText('Sem sinal')).toBeVisible();
		expect(container.querySelector('svg')).toBeInTheDocument();
	});

	it('should keep the icon when a custom label is given', () => {
		const { container } = render(<StateBadge state="done" label="Concluída" />);

		expect(screen.getByText('Concluída')).toBeVisible();
		expect(container.querySelector('svg')).toBeInTheDocument();
	});
});
