import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { callTreeByRequest, type RequestTree, type TreeNode } from '../../../domain/call-tree';
import { callDurationMs, type Session } from '../../../domain/session';
import type { Roster, RosterEntry } from '../../../domain/team-roster';
import { callBadge, callTime, callTokensLabel, requestTitle } from '../../format';
import { AgentAvatar } from '../../kit/agent-avatar/agent-avatar';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { TreeNode as Node } from '../../kit/tree-node/tree-node';
import { texts } from '../../texts';
import { RequestHeader } from '../request-header/request-header';
import styles from './call-tree.module.css';

interface Selection {
	now: Date;
	selectedId: string | null;
	onSelect: (id: string) => void;
}

interface CallTreeProps extends Selection {
	session: Session;
	roster?: Roster | undefined;
}

interface Row {
	id: string;
	level: number;
	parentId: string | null;
	expandable: boolean;
	node: TreeNode | null;
}

const ROOT_ID: string = '';

function rowsOf(
	nodes: readonly TreeNode[],
	level: number,
	parentId: string | null,
	collapsed: ReadonlySet<string>,
): Row[] {
	return nodes.flatMap((node: TreeNode): Row[] => [
		{ id: node.call.id, level, parentId, expandable: node.children.length > 0, node },
		...(collapsed.has(node.call.id)
			? []
			: rowsOf(node.children, level + 1, node.call.id, collapsed)),
	]);
}

function Tree({
	label,
	nodes,
	withRoot,
	selection: { now, selectedId, onSelect },
}: {
	label: string;
	nodes: readonly TreeNode[];
	withRoot: boolean;
	selection: Selection;
}): React.JSX.Element {
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set<string>());
	const [focusedId, setFocusedId] = useState<string | null>(null);
	const items: React.RefObject<Map<string, HTMLButtonElement>> = useRef(
		new Map<string, HTMLButtonElement>(),
	);
	const root: Row[] = withRoot
		? [{ id: ROOT_ID, level: 1, parentId: null, expandable: nodes.length > 0, node: null }]
		: [];
	const rows: Row[] = [
		...root,
		...(withRoot && collapsed.has(ROOT_ID)
			? []
			: rowsOf(nodes, withRoot ? 2 : 1, withRoot ? ROOT_ID : null, collapsed)),
	];
	const has = (id: string | null): boolean => rows.some((row: Row): boolean => row.id === id);
	const preferred: string | null = has(focusedId) ? focusedId : selectedId;
	const tabStop: string | undefined =
		rows.find((row: Row): boolean => row.id === preferred)?.id ?? rows[0]?.id;

	function toggle(id: string): void {
		const next: Set<string> = new Set<string>(collapsed);
		if (!next.delete(id)) next.add(id);
		setCollapsed(next);
	}

	function focus(row: Row | undefined): void {
		if (row) items.current.get(row.id)?.focus();
	}

	function onKeyDown(event: KeyboardEvent, row: Row, index: number): void {
		const open: boolean = row.expandable && !collapsed.has(row.id);
		const moves: Record<string, () => void> = {
			ArrowDown: () => focus(rows[index + 1]),
			ArrowUp: () => focus(rows[index - 1]),
			Home: () => focus(rows[0]),
			End: () => focus(rows.at(-1)),
			ArrowRight: () => {
				if (!row.expandable) return;
				if (open) focus(rows[index + 1]);
				else toggle(row.id);
			},
			ArrowLeft: () => {
				if (open) toggle(row.id);
				else focus(rows.find((other: Row): boolean => other.id === row.parentId));
			},
		};
		const move: (() => void) | undefined = moves[event.key];
		if (!move) return;
		event.preventDefault();
		move();
	}

	return (
		<div role="tree" aria-label={label} className={styles.tree}>
			{rows.map((row: Row, index: number) => {
				const call: TreeNode['call'] | undefined = row.node?.call;
				const ms: number = call ? callDurationMs(call, now) : 0;
				return (
					<Node
						key={row.id}
						ref={(element: HTMLButtonElement | null) => {
							if (element) items.current.set(row.id, element);
							else items.current.delete(row.id);
						}}
						agentType={call ? call.agentType : null}
						level={row.level}
						name={call ? call.agentType : texts.live.orchestrator}
						state={call ? callBadge(call.status, ms).state : undefined}
						time={call ? callTime(call.status, ms) : undefined}
						meta={call ? (callTokensLabel(call) ?? undefined) : texts.live.mainSession}
						expanded={row.expandable ? !collapsed.has(row.id) : undefined}
						selected={call !== undefined && call.id === selectedId}
						description={call?.description}
						onToggle={
							call && row.expandable
								? () => {
										toggle(row.id);
										focus(row);
									}
								: undefined
						}
						data-call-id={call?.id}
						tabIndex={row.id === tabStop ? 0 : -1}
						onFocus={() => setFocusedId(row.id)}
						onKeyDown={(event: KeyboardEvent) => onKeyDown(event, row, index)}
						onClick={() => (call ? onSelect(call.id) : toggle(row.id))}
					/>
				);
			})}
		</div>
	);
}

function RequestBlock({
	entry: { request, tree },
	selection,
}: {
	entry: RequestTree;
	selection: Selection;
}): React.JSX.Element {
	const titleId: string = useId();

	return (
		<li className={styles.block}>
			<RequestHeader id={titleId} request={request} />
			{tree.orchestrated.length > 0 || tree.unlinked.length === 0 ? (
				<Tree
					label={texts.live.treeOf(requestTitle(request))}
					nodes={tree.orchestrated}
					withRoot
					selection={selection}
				/>
			) : null}
			{tree.unlinked.length > 0 ? (
				<>
					<h4 className={styles.unknown}>{texts.live.unknownCaller}</h4>
					<Tree
						label={texts.live.unknownCaller}
						nodes={tree.unlinked}
						withRoot={false}
						selection={selection}
					/>
				</>
			) : null}
		</li>
	);
}

function Uncalled({ roster }: { roster: Roster }): React.JSX.Element | null {
	const titleId: string = useId();
	const agents: RosterEntry[] = roster.agents.filter(
		(entry: RosterEntry): boolean => entry.state === 'never_called',
	);
	if (agents.length === 0) return null;

	return (
		<div className={styles.uncalled}>
			<h3 id={titleId} className={styles.caps}>
				{texts.live.uncalled}
			</h3>
			<ul aria-labelledby={titleId} className={styles.list}>
				{agents.map(({ agentType }: RosterEntry) => (
					<li key={agentType} className={styles.agent}>
						<AgentAvatar agentType={agentType} size="sm" />
						<span className={styles.name}>{agentType}</span>
						<StateBadge state="neverCalled" variant="icon" />
					</li>
				))}
			</ul>
		</div>
	);
}

export function CallTree({
	session,
	roster,
	now,
	selectedId,
	onSelect,
}: CallTreeProps): React.JSX.Element {
	const selection: Selection = { now, selectedId, onSelect };
	const requests: RequestTree[] = callTreeByRequest(session);

	return (
		<section aria-label={texts.live.tree} className={styles.panel}>
			{requests.length === 0 ? <p className={styles.empty}>{texts.live.noCalls}</p> : null}
			<ul className={styles.requests}>
				{requests.map((entry: RequestTree) => (
					<RequestBlock
						key={entry.request.requestId ?? entry.request.time}
						entry={entry}
						selection={selection}
					/>
				))}
			</ul>
			{roster ? <Uncalled roster={roster} /> : null}
		</section>
	);
}
