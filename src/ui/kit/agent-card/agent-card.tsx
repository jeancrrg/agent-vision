import type { ReactNode } from 'react';
import { texts } from '../../texts';
import { AgentAvatar, agentColorOf, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { Button } from '../button/button';
import { CopyIcon, WarningIcon } from '../icons/icons';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import styles from './agent-card.module.css';

interface SizeProps {
	size?: 'team' | 'catalog';
}

type ValidAgentCardProps = SizeProps &
	AgentIdentity & {
		kind: 'agent';
		name: string;
		model?: string | undefined;
		description: string;
		state: BadgeState;
		stateLabel?: string | undefined;
		toolCount?: number | undefined;
		selected?: boolean;
		disabled?: boolean;
		onSelect?: (() => void) | undefined;
	};

type InvalidAgentCardProps = SizeProps & {
	kind: 'invalid';
	path: string;
	reason: ReactNode;
	onCopyPath: () => void;
};

type AgentCardProps = ValidAgentCardProps | InvalidAgentCardProps;

function ValidAgentCard({
	size = 'team',
	agentType,
	color,
	variant,
	name,
	model,
	description,
	state,
	stateLabel,
	toolCount,
	selected = false,
	disabled = false,
	onSelect,
}: ValidAgentCardProps): React.JSX.Element {
	const className: string = `${styles.card} ${styles.agent} ${styles[size]}`;
	const content: ReactNode = (
		<>
			<span className={styles.header}>
				<AgentAvatar
					agentType={agentType}
					color={color}
					variant={variant}
					size="lg"
					off={state === 'noSignal'}
				/>
				<span className={styles.identity}>
					<span className={styles.name} data-agent-color={agentColorOf(agentType, color)}>
						{name}
					</span>
					{model ? (
						<span className={styles.model}>{texts.kit.agentModel(model)}</span>
					) : null}
				</span>
			</span>
			<span className={styles.description}>{description}</span>
			<span className={styles.footer}>
				<StateBadge state={state} {...(stateLabel ? { label: stateLabel } : {})} />
				{toolCount !== undefined ? (
					<span className={styles.tools}>{texts.kit.agentTools(toolCount)}</span>
				) : null}
			</span>
		</>
	);

	if (onSelect) {
		return (
			<button
				type="button"
				aria-pressed={selected}
				disabled={disabled}
				onClick={onSelect}
				className={`${className} ${styles.interactive}`}
			>
				{content}
			</button>
		);
	}

	return <article className={className}>{content}</article>;
}

function InvalidAgentCard({
	size = 'team',
	path,
	reason,
	onCopyPath,
}: InvalidAgentCardProps): React.JSX.Element {
	return (
		<article className={`${styles.card} ${styles.invalid} ${styles[size]}`}>
			<div className={styles.strip}>
				<WarningIcon />
				{texts.kit.invalidAgent}
			</div>
			<div className={styles.body}>
				<span className={styles.path}>{path}</span>
				<span className={styles.reason}>{reason}</span>
				<div>
					<Button size="xs" onClick={onCopyPath}>
						<CopyIcon />
						{texts.kit.copyPath}
					</Button>
				</div>
			</div>
		</article>
	);
}

export function AgentCard(props: AgentCardProps): React.JSX.Element {
	return props.kind === 'invalid' ? (
		<InvalidAgentCard {...props} />
	) : (
		<ValidAgentCard {...props} />
	);
}
