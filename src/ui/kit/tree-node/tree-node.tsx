import type { ComponentPropsWithRef } from 'react';
import { AgentAvatar, type AgentIdentity } from '../agent-avatar/agent-avatar';
import { StateBadge, type BadgeState } from '../state-badge/state-badge';
import styles from './tree-node.module.css';

type TreeNodeProps = Omit<
	ComponentPropsWithRef<'button'>,
	'children' | 'name' | 'color' | 'role' | 'aria-level' | 'aria-expanded' | 'aria-selected'
> &
	AgentIdentity & {
		level: number;
		name: string;
		state: BadgeState;
		time?: string | undefined;
		expanded?: boolean | undefined;
		selected?: boolean;
	};

export function TreeNode({
	agentType,
	color,
	variant,
	level,
	name,
	state,
	time,
	expanded,
	selected = false,
	type = 'button',
	className = '',
	...props
}: TreeNodeProps): React.JSX.Element {
	const guides: number[] = Array.from(
		{ length: Math.max(0, level - 1) },
		(_: unknown, index: number): number => index,
	);

	return (
		<div role="none" className={styles.row}>
			{guides.map((guide: number) => (
				<span key={guide} aria-hidden="true" className={styles.guide} />
			))}
			<button
				{...props}
				type={type}
				role="treeitem"
				aria-level={level}
				aria-expanded={expanded}
				aria-selected={selected}
				className={`${styles.node} ${className}`}
			>
				<AgentAvatar
					agentType={agentType}
					color={color}
					variant={variant}
					size="sm"
					off={state === 'noSignal'}
				/>
				<span className={styles.name}>{name}</span>{' '}
				<span className={styles.state}>
					<StateBadge state={state} variant="mono" {...(time ? { label: time } : {})} />
				</span>
			</button>
		</div>
	);
}
