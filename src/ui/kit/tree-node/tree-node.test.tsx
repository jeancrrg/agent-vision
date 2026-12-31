import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { BadgeState } from '../state-badge/state-badge';
import { TreeNode } from './tree-node';
import styles from './tree-node.module.css';

function show(node: React.JSX.Element): HTMLElement {
	return render(
		<div role="tree" aria-label="Chamadas">
			{node}
		</div>,
	).container;
}

describe('TreeNode', () => {
	it.each([1, 2, 4])(
		'should expose aria-level %i and draw one hidden guide per parent level',
		(level: number) => {
			const container: HTMLElement = show(
				<TreeNode agentType="alpha" level={level} name="alpha" state="active" />,
			);

			expect(screen.getByRole('treeitem')).toHaveAttribute('aria-level', String(level));
			const guides: NodeListOf<Element> = container.querySelectorAll(`.${styles.guide}`);
			expect(guides).toHaveLength(level - 1);
			for (const guide of guides) expect(guide).toHaveAttribute('aria-hidden', 'true');
		},
	);

	it.each<[BadgeState, string]>([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Esperando agentes'],
		['neverCalled', 'Nunca chamado'],
	])(
		'should show the icon and the text when the state is %s',
		(state: BadgeState, text: string) => {
			show(<TreeNode agentType="alpha" level={1} name="alpha" state={state} />);

			expect(screen.getByText(text)).toBeVisible();
			expect(screen.getByTitle(text).querySelector('svg')).toHaveAttribute(
				'aria-hidden',
				'true',
			);
		},
	);

	it('should keep the state text in the accessible name when a time replaces it visually', () => {
		show(<TreeNode agentType="alpha" level={1} name="alpha" state="done" time="42s" />);

		expect(screen.getByRole('treeitem')).toHaveAccessibleName(/alpha.*Concluído.*42s/);
	});

	it.each([
		[undefined, null],
		[false, 'false'],
		[true, 'true'],
	])(
		'should map expanded %s to aria-expanded %s',
		(expanded: boolean | undefined, attribute: string | null) => {
			show(
				<TreeNode
					agentType="alpha"
					level={1}
					name="alpha"
					state="idle"
					expanded={expanded}
				/>,
			);

			expect(screen.getByRole('treeitem').getAttribute('aria-expanded')).toBe(attribute);
		},
	);

	it.each([
		[false, 'false'],
		[true, 'true'],
	])('should expose aria-selected %s as %s', (selected: boolean, attribute: string) => {
		show(
			<TreeNode agentType="alpha" level={1} name="alpha" state="idle" selected={selected} />,
		);

		expect(screen.getByRole('treeitem')).toHaveAttribute('aria-selected', attribute);
	});

	it('should turn the avatar off when the agent has no signal', () => {
		show(<TreeNode agentType="alpha" level={1} name="alpha" state="noSignal" />);

		expect(
			screen
				.getByRole('treeitem')
				.querySelector<SVGElement>('svg[data-agent-color]')
				?.style.getPropertyValue('--sprite-base'),
		).toBe('var(--robot-metal)');
	});

	it('should render no state badge when there is no state', () => {
		show(<TreeNode agentType={null} level={1} name="orquestrador" meta="Sessão principal" />);

		const item: HTMLElement = screen.getByRole('treeitem');
		expect(item).toHaveAccessibleName(/^orquestrador\s+Sessão principal$/);
		expect(item).not.toHaveTextContent(/Ativo|Concluído|Sem sinal/);
	});

	it('should show name, description and meta in that order when all are given', () => {
		show(
			<TreeNode
				agentType="alpha"
				level={2}
				name="alpha"
				description="Montar a tela"
				meta="950 tokens"
				state="done"
				time="42s"
			/>,
		);

		const item: HTMLElement = screen.getByRole('treeitem');
		expect(item).toHaveAccessibleName(/^alpha\s+Montar a tela\s+950 tokens\s+Concluído/);
		expect(item.textContent).toBe('alpha Montar a tela 950 tokens Concluído 42s');
		expect(screen.getByTitle('Montar a tela')).toHaveTextContent('Montar a tela');
	});

	it('should render no chevron when there is no toggle handler', () => {
		const container: HTMLElement = show(
			<TreeNode agentType="alpha" level={1} name="alpha" state="idle" expanded />,
		);

		expect(container.querySelector('[data-tree-toggle]')).not.toBeInTheDocument();
	});

	it.each([
		[true, false],
		[false, true],
	])(
		'should rotate the chevron according to expanded %s',
		(expanded: boolean, closed: boolean) => {
			const container: HTMLElement = show(
				<TreeNode
					agentType="alpha"
					level={1}
					name="alpha"
					state="idle"
					expanded={expanded}
					onToggle={vi.fn()}
				/>,
			);

			const chevron: Element | null = container.querySelector('[data-tree-toggle]');
			expect(chevron).toHaveAttribute('aria-hidden', 'true');
			expect(chevron?.classList.contains(styles.closed ?? '')).toBe(closed);
		},
	);

	it('should toggle without activating the node or taking the focus on mouse down', () => {
		const onToggle: Mock<() => void> = vi.fn();
		const onClick: Mock<() => void> = vi.fn();
		const container: HTMLElement = show(
			<TreeNode
				agentType="alpha"
				level={1}
				name="alpha"
				state="idle"
				expanded
				onToggle={onToggle}
				onClick={onClick}
			/>,
		);
		const chevron: Element | null = container.querySelector('[data-tree-toggle]');
		if (!chevron) throw new Error('chevron not rendered');

		expect(fireEvent.mouseDown(chevron)).toBe(false);
		fireEvent.click(chevron);

		expect(onToggle).toHaveBeenCalledOnce();
		expect(onClick).not.toHaveBeenCalled();
	});

	it('should forward key and click events to the owner of the tree', () => {
		const onKeyDown: Mock<() => void> = vi.fn();
		const onClick: Mock<() => void> = vi.fn();
		show(
			<TreeNode
				agentType="alpha"
				level={1}
				name="alpha"
				state="idle"
				onKeyDown={onKeyDown}
				onClick={onClick}
			/>,
		);

		fireEvent.keyDown(screen.getByRole('treeitem'), { key: 'ArrowRight' });
		fireEvent.click(screen.getByRole('treeitem'));

		expect(onKeyDown).toHaveBeenCalledOnce();
		expect(onClick).toHaveBeenCalledOnce();
	});

	it('should be disabled natively and not call onClick when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		show(
			<TreeNode
				agentType="alpha"
				level={1}
				name="alpha"
				state="idle"
				disabled
				onClick={onClick}
			/>,
		);

		fireEvent.click(screen.getByRole('treeitem'));

		expect(screen.getByRole('treeitem')).toBeDisabled();
		expect(onClick).not.toHaveBeenCalled();
	});
});
