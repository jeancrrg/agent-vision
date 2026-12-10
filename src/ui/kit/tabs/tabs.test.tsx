import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tabs } from './tabs';

describe('US-04: abas acessíveis por teclado (RNF20)', () => {
	const tabs: { id: string; label: string; content: string }[] = [
		{ id: 'tree', label: 'Árvore', content: 'conteúdo árvore' },
		{ id: 'seq', label: 'Sequência', content: 'conteúdo sequência' },
		{ id: 'log', label: 'Atividade', content: 'conteúdo atividade' },
	];
	const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

	it('só a aba selecionada entra na ordem de tabulação e rotula o painel', () => {
		render(<Tabs label="Painéis" tabs={tabs} />);

		expect(screen.getByRole('tablist', { name: 'Painéis' })).toBeInTheDocument();
		expect(tab('Árvore')).toHaveAttribute('aria-selected', 'true');
		expect(tab('Árvore')).toHaveAttribute('tabindex', '0');
		expect(tab('Sequência')).toHaveAttribute('tabindex', '-1');
		expect(screen.getByRole('tabpanel', { name: 'Árvore' })).toHaveTextContent(
			'conteúdo árvore',
		);
		expect(tab('Árvore')).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
	});

	it('setas, Home e End movem o foco e a seleção, dando a volta', () => {
		render(<Tabs label="Painéis" tabs={tabs} />);
		const press = (key: string): boolean => fireEvent.keyDown(document.activeElement!, { key });
		tab('Árvore').focus();

		for (const [key, expected] of [
			['ArrowRight', 'Sequência'],
			['End', 'Atividade'],
			['ArrowRight', 'Árvore'],
			['ArrowLeft', 'Atividade'],
			['Home', 'Árvore'],
		] as const) {
			press(key);
			expect(tab(expected)).toHaveFocus();
			expect(tab(expected)).toHaveAttribute('aria-selected', 'true');
		}
	});

	it('clique troca o painel', () => {
		render(<Tabs label="Painéis" tabs={tabs} />);

		fireEvent.click(tab('Sequência'));

		expect(screen.getByRole('tabpanel')).toHaveTextContent('conteúdo sequência');
	});
});
