import { useId, type ReactNode } from 'react';
import { agentLook } from '../../../domain/agent-look';
import { callTree, type CallTree as Tree, type TreeNode } from '../../../domain/call-tree';
import { callDurationMs, type AgentCall, type Session } from '../../../domain/session';
import { callBadge, callTokensLabel } from '../../format';
import { AgentAvatar } from '../../kit/agent-avatar/agent-avatar';
import { DashedCircleIcon } from '../../kit/icons/icons';
import { StateBadge, type BadgeState } from '../../kit/state-badge/state-badge';
import { texts } from '../../texts';
import styles from './call-tree.module.css';

const NODE_WIDTH: number = 360;
const NODE_HEIGHT: number = 76;
const NODE_GAP: number = 8;
const INDENT: number = 28;
const RAIL: number = INDENT / 2;
const ROW: number = NODE_HEIGHT + NODE_GAP;
const EDGE: number = 1;

interface Selection {
	now: Date;
	selectedId: string | null;
	onSelect: (id: string) => void;
}

interface CallTreeProps extends Selection {
	session: Session;
}

const rowsIn = (nodes: readonly TreeNode[]): number =>
	nodes.reduce((sum: number, node: TreeNode): number => sum + 1 + rowsIn(node.children), 0);

const depthOf = (nodes: readonly TreeNode[]): number =>
	nodes.reduce(
		(deepest: number, node: TreeNode): number => Math.max(deepest, 1 + depthOf(node.children)),
		0,
	);

function offsetsOf(nodes: readonly TreeNode[]): number[] {
	return nodes.map((_: TreeNode, index: number): number => rowsIn(nodes.slice(0, index)) * ROW);
}

function Box({ children }: { children: ReactNode }): React.JSX.Element {
	return (
		<foreignObject x={0} y={0} width={NODE_WIDTH} height={NODE_HEIGHT}>
			{children}
		</foreignObject>
	);
}

function CallNode({
	call,
	selection: { now, selectedId, onSelect },
}: {
	call: AgentCall;
	selection: Selection;
}): React.JSX.Element {
	const badge: { state: BadgeState; label: string } = callBadge(
		call.status,
		callDurationMs(call, now),
	);
	const tokens: string | null = callTokensLabel(call);

	return (
		<Box>
			<button
				type="button"
				aria-pressed={selectedId === call.id}
				data-agent-color={agentLook(call.agentType).color}
				data-call-id={call.id}
				className={`${styles.node} ${styles.button}`}
				onClick={() => onSelect(call.id)}
			>
				<AgentAvatar
					agentType={call.agentType}
					size="md"
					off={call.status === 'no_signal'}
				/>
				<span className={styles.text}>
					<span className={styles.name}>{call.agentType}</span>
					{call.description ? (
						<span className={styles.description} title={call.description}>
							{call.description}
						</span>
					) : null}
					<span className={styles.meta}>
						<StateBadge state={badge.state} label={badge.label} variant="plain" />
						{tokens ? <span className={styles.tokens}>{tokens}</span> : null}
					</span>
				</span>
			</button>
		</Box>
	);
}

function Branches({
	nodes,
	selection,
}: {
	nodes: readonly TreeNode[];
	selection: Selection;
}): React.JSX.Element | null {
	if (nodes.length === 0) return null;
	const offsets: number[] = offsetsOf(nodes);

	return (
		<>
			{nodes.map(({ call }: TreeNode, index: number) => (
				<path
					key={call.id}
					aria-hidden="true"
					className={styles.edge}
					d={`M${RAIL} ${NODE_HEIGHT}V${ROW + (offsets[index] ?? 0) + NODE_HEIGHT / 2}H${INDENT}`}
				/>
			))}
			<g role="list" transform={`translate(${INDENT} ${ROW})`}>
				{nodes.map((node: TreeNode, index: number) => (
					<g
						key={node.call.id}
						role="listitem"
						transform={`translate(0 ${offsets[index] ?? 0})`}
					>
						<CallNode call={node.call} selection={selection} />
						<Branches nodes={node.children} selection={selection} />
					</g>
				))}
			</g>
		</>
	);
}

export function CallTree({ session, now, selectedId, onSelect }: CallTreeProps): React.JSX.Element {
	const titleId: string = useId();
	const { orchestrated, unlinked }: Tree = callTree(session);
	const selection: Selection = { now, selectedId, onSelect };
	const orchestratorRows: number = 1 + rowsIn(orchestrated);
	const unlinkedRows: number = unlinked.length > 0 ? 1 + rowsIn(unlinked) : 0;
	const depth: number = Math.max(depthOf(orchestrated), depthOf(unlinked));
	const width: number = NODE_WIDTH + depth * INDENT + EDGE * 2;
	const height: number = (orchestratorRows + unlinkedRows) * ROW + EDGE * 2;

	return (
		<section aria-labelledby={titleId} className={styles.panel}>
			<h2 id={titleId} className={styles.title}>
				{texts.live.tree}
			</h2>
			<svg
				role="group"
				aria-labelledby={titleId}
				width={width}
				height={height}
				viewBox={`${-EDGE} ${-EDGE} ${width} ${height}`}
				className={styles.tree}
			>
				<g role="list">
					<g role="listitem">
						<Box>
							<div className={styles.node} data-agent-color="gold">
								<AgentAvatar agentType={null} size="md" />
								<span className={styles.text}>
									<span className={styles.name}>{texts.live.orchestrator}</span>
									<span className={styles.description}>
										{texts.live.mainSession}
									</span>
								</span>
							</div>
						</Box>
						<Branches nodes={orchestrated} selection={selection} />
					</g>
					{unlinked.length > 0 ? (
						<g role="listitem" transform={`translate(0 ${orchestratorRows * ROW})`}>
							<Box>
								<div className={`${styles.node} ${styles.unknown}`}>
									<DashedCircleIcon />
									<span>{texts.live.unknownCaller}</span>
								</div>
							</Box>
							<Branches nodes={unlinked} selection={selection} />
						</g>
					) : null}
				</g>
			</svg>
		</section>
	);
}
