import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tabs } from './tabs';

describe('Tabs', () => {
	const tabs: { id: string; label: string; content: string }[] = [
		{ id: 'tree', label: 'Árvore', content: 'conteúdo árvore' },
		{ id: 'seq', label: 'Sequência', content: 'conteúdo sequência' },
		{ id: 'log', label: 'Atividade', content: 'conteúdo atividade' },
	];
	const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

	it('should keep only the selected tab in the tab order and label the panel with it', () => {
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

	it('should move focus and selection with wrap-around when arrows, Home or End are pressed', () => {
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

	const withDisabled: {
		id: string;
		label: string;
		content: string;
		disabled: boolean;
	}[] = [
		{ id: 'first', label: 'Primeira', content: 'um', disabled: true },
		{ id: 'tree', label: 'Árvore', content: 'dois', disabled: false },
		{ id: 'seq', label: 'Sequência', content: 'três', disabled: true },
		{ id: 'log', label: 'Atividade', content: 'quatro', disabled: false },
		{ id: 'last', label: 'Última', content: 'cinco', disabled: true },
	];

	it('should select the first enabled tab when the first tab is disabled', () => {
		render(<Tabs label="Painéis" tabs={withDisabled} />);

		expect(tab('Primeira')).toBeDisabled();
		expect(tab('Primeira')).toHaveAttribute('aria-selected', 'false');
		expect(tab('Árvore')).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('tabpanel', { name: 'Árvore' })).toHaveTextContent('dois');
	});

	it.each([
		['Árvore', 'ArrowRight', 'Atividade'],
		['Árvore', 'ArrowLeft', 'Atividade'],
		['Árvore', 'End', 'Atividade'],
		['Árvore', 'Home', 'Árvore'],
	])(
		'should skip disabled tabs from %s with %s and land on %s',
		(from: string, key: string, expected: string) => {
			render(<Tabs label="Painéis" tabs={withDisabled} />);
			tab(from).focus();

			fireEvent.keyDown(tab(from), { key });

			expect(tab(expected)).toHaveAttribute('aria-selected', 'true');
			expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
			if (expected !== from) expect(tab(expected)).toHaveFocus();
		},
	);

	it('should wrap over disabled tabs when moving right from the last enabled tab', () => {
		render(<Tabs label="Painéis" tabs={withDisabled} />);
		fireEvent.click(tab('Atividade'));
		tab('Atividade').focus();

		fireEvent.keyDown(tab('Atividade'), { key: 'ArrowRight' });

		expect(tab('Árvore')).toHaveFocus();
	});

	it('should not select a disabled tab when it is clicked', () => {
		render(<Tabs label="Painéis" tabs={withDisabled} />);

		fireEvent.click(tab('Sequência'));

		expect(tab('Sequência')).toHaveAttribute('aria-selected', 'false');
		expect(screen.getByRole('tabpanel')).toHaveTextContent('dois');
	});

	it('should fall back to an enabled tab when the selected tab becomes disabled', () => {
		const { rerender } = render(<Tabs label="Painéis" tabs={tabs} />);
		fireEvent.click(tab('Sequência'));

		rerender(
			<Tabs
				label="Painéis"
				tabs={tabs.map((item: { id: string; label: string; content: string }) => ({
					...item,
					disabled: item.id === 'seq',
				}))}
			/>,
		);

		expect(tab('Árvore')).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('tabpanel')).toHaveTextContent('conteúdo árvore');
	});

	it('should render nothing when every tab is disabled', () => {
		const { container } = render(
			<Tabs label="Painéis" tabs={[{ id: 'a', label: 'A', content: 'a', disabled: true }]} />,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it('should ignore keys that do not navigate', () => {
		render(<Tabs label="Painéis" tabs={tabs} />);

		expect(fireEvent.keyDown(tab('Árvore'), { key: 'a' })).toBe(true);
		expect(tab('Árvore')).toHaveAttribute('aria-selected', 'true');
	});

	it('should switch the panel when a tab is clicked', () => {
		render(<Tabs label="Painéis" tabs={tabs} />);

		fireEvent.click(tab('Sequência'));

		expect(screen.getByRole('tabpanel')).toHaveTextContent('conteúdo sequência');
	});
});
