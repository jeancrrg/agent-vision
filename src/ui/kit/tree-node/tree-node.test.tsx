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
		['idle', 'Aguardando'],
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
