import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { BadgeState } from '../state-badge/state-badge';
import { AgentCard } from './agent-card';
import styles from './agent-card.module.css';

const agent: {
	kind: 'agent';
	agentType: string;
	name: string;
	description: string;
	state: BadgeState;
} = {
	kind: 'agent',
	agentType: 'alpha',
	name: 'alpha',
	description: 'Revisa mudanças sintéticas',
	state: 'done',
};

const baseColorOf = (container: HTMLElement): string | undefined =>
	container
		.querySelector<SVGElement>('svg[data-agent-color]')
		?.style.getPropertyValue('--sprite-base');

describe('AgentCard', () => {
	it('should display name, model, description, state and tool count', () => {
		render(<AgentCard {...agent} model="sonnet" toolCount={3} />);

		const card: HTMLElement = screen.getByRole('article');
		expect(within(card).getByText('alpha')).toBeVisible();
		expect(within(card).getByText('modelo sonnet')).toBeVisible();
		expect(within(card).getByText('Revisa mudanças sintéticas')).toBeVisible();
		expect(within(card).getByText('Concluído')).toBeVisible();
		expect(within(card).getByText('3 ferramentas')).toBeVisible();
	});

	it('should omit model and tool count when they are unknown', () => {
		render(<AgentCard {...agent} />);

		expect(screen.queryByText(/modelo/)).not.toBeInTheDocument();
		expect(screen.queryByText(/ferramenta/)).not.toBeInTheDocument();
	});

	it.each([
		[0, '0 ferramentas'],
		[1, '1 ferramenta'],
	])('should display a tool count of %i as "%s"', (count: number, text: string) => {
		render(<AgentCard {...agent} toolCount={count} />);

		expect(screen.getByText(text)).toBeVisible();
	});

	it.each<[BadgeState, string]>([
		['active', 'Ativo'],
		['done', 'Concluído'],
		['noSignal', 'Sem sinal'],
		['idle', 'Esperando agentes'],
		['neverCalled', 'Nunca chamado'],
	])('should show icon and text when the state is %s', (state: BadgeState, text: string) => {
		render(<AgentCard {...agent} state={state} />);

		expect(screen.getByText(text)).toBeVisible();
		expect(screen.getByText(text).parentElement?.querySelector('svg')).toBeInTheDocument();
	});

	it('should use the custom state label when given', () => {
		render(<AgentCard {...agent} stateLabel="Concluída" />);

		expect(screen.getByText('Concluída')).toBeVisible();
	});

	it('should turn the avatar off only when the agent has no signal', () => {
		const { container, rerender } = render(<AgentCard {...agent} state="noSignal" />);
		expect(baseColorOf(container)).toBe('var(--robot-metal)');

		rerender(<AgentCard {...agent} state="active" />);

		expect(baseColorOf(container)).not.toBe('var(--robot-metal)');
	});

	it('should color the name with the chosen agent color', () => {
		render(<AgentCard {...agent} color={9} />);

		expect(screen.getByText('alpha')).toHaveAttribute('data-agent-color', '9');
	});

	it.each(['team', 'catalog'] as const)(
		'should apply the %s size class when that size is given',
		(size: 'team' | 'catalog') => {
			render(<AgentCard {...agent} size={size} />);

			expect(screen.getByRole('article')).toHaveClass(styles[size] ?? '');
		},
	);

	it('should not be interactive when there is no selection handler', () => {
		render(<AgentCard {...agent} />);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it.each([
		[false, 'false'],
		[true, 'true'],
	])(
		'should be a toggle button with aria-pressed %s as %s when it is selectable',
		(selected: boolean, pressed: string) => {
			const onSelect: Mock<() => void> = vi.fn();
			render(<AgentCard {...agent} selected={selected} onSelect={onSelect} />);

			const card: HTMLElement = screen.getByRole('button', { name: /alpha.*Concluído/ });
			expect(card).toHaveAttribute('aria-pressed', pressed);
			fireEvent.click(card);
			expect(onSelect).toHaveBeenCalledOnce();
		},
	);

	it('should be disabled natively and not select when disabled', () => {
		const onSelect: Mock<() => void> = vi.fn();
		render(<AgentCard {...agent} disabled onSelect={onSelect} />);

		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onSelect).not.toHaveBeenCalled();
	});
});

describe('AgentCard when invalid', () => {
	const invalid: { kind: 'invalid'; path: string; reason: string } = {
		kind: 'invalid',
		path: '.claude/agents/quebrado.md',
		reason: 'frontmatter sem o campo name',
	};

	it('should show the warning icon with text, the path and the reason', () => {
		render(<AgentCard {...invalid} onCopyPath={vi.fn()} />);

		const card: HTMLElement = screen.getByRole('article');
		const strip: HTMLElement = within(card).getByText('Agente inválido');
		expect(strip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
		expect(within(card).getByText('.claude/agents/quebrado.md')).toBeVisible();
		expect(within(card).getByText('frontmatter sem o campo name')).toBeVisible();
		expect(card).toHaveClass(styles.invalid ?? '', styles.team ?? '');
	});

	it('should call onCopyPath when the copy button is clicked', () => {
		const onCopyPath: Mock<() => void> = vi.fn();
		render(<AgentCard {...invalid} size="catalog" onCopyPath={onCopyPath} />);

		fireEvent.click(screen.getByRole('button', { name: 'Copiar caminho' }));

		expect(onCopyPath).toHaveBeenCalledOnce();
	});

	it('should render the reason as text when it contains markup', () => {
		const { container } = render(
			<AgentCard {...invalid} reason="<img src=x onerror=alert(1)>" onCopyPath={vi.fn()} />,
		);

		expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeVisible();
		expect(container.querySelector('img')).not.toBeInTheDocument();
	});
});
