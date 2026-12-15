import { useEffect, useId, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams, type SetURLSearchParams } from 'react-router';
import type { LiveFeed } from '../../../application/live-feed';
import type { OpenedProject } from '../../../application/project-catalog';
import {
	sessionsInProgress,
	tokenTotal,
	type AgentCall,
	type CallStatus,
	type Session,
} from '../../../domain/session';
import { teamRoster } from '../../../domain/team-roster';
import closedOffice from '../../assets/closed-office.svg';
import { formatStart, formatTokens } from '../../format';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { PlayIcon, WarningIcon } from '../../kit/icons/icons';
import { Tabs } from '../../kit/tabs/tabs';
import { OfficeScene } from '../../scene/office-scene/office-scene';
import { type Announcement, type LiveState, useLiveSnapshot } from '../../state/use-live-snapshot';
import { useNow } from '../../state/use-now';
import { texts } from '../../texts';
import { CallDetail } from '../../viz/call-detail/call-detail';
import { CallSequence } from '../../viz/call-sequence/call-sequence';
import { CallTree } from '../../viz/call-tree/call-tree';
import { TeamRoster } from '../../viz/team-roster/team-roster';
import { Screen } from '../screen/screen';
import styles from './live.module.css';

const CLOCK_MS: number = 1000;

const announcements: Record<CallStatus, (agent: string) => string> = {
	running: texts.live.started,
	done: texts.live.finished,
	no_signal: texts.live.lostSignal,
};

interface NoticeProps {
	title: string;
	text: string;
	art?: string;
	alert?: boolean;
	children?: React.ReactNode;
}

function Notice({ title, text, art, alert, children }: NoticeProps): React.JSX.Element {
	const titleId: string = useId();

	return (
		<Screen title={texts.screens.live}>
			<Card aria-labelledby={titleId} className={styles.notice}>
				{art ? <img src={art} alt="" className={styles.art} /> : null}
				<h2 id={titleId}>{title}</h2>
				<p role={alert ? 'alert' : undefined} className={styles.muted}>
					{text}
				</p>
				{children}
			</Card>
		</Screen>
	);
}

function Counter({
	value,
	label,
	tone = '',
	icon,
}: {
	value: string | number;
	label: string;
	tone?: string | undefined;
	icon?: React.ReactNode;
}): React.JSX.Element {
	return (
		<li className={`${styles.counter} ${tone}`}>
			{icon}
			<span className={styles.value}>{value}</span>{' '}
			<span className={styles.label}>{label}</span>
		</li>
	);
}

interface BoardProps {
	projectName: string;
	team: readonly string[];
	sessions: readonly Session[];
}

function Board({ projectName, team, sessions }: BoardProps): React.JSX.Element | null {
	const [params, setParams]: [URLSearchParams, SetURLSearchParams] = useSearchParams();
	const [firstId] = useState<string | undefined>(sessions[0]?.id);
	const now: Date = useNow(CLOCK_MS);
	const sessionSelect: string = useId();
	const detail: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const opener: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const focusDetail: React.RefObject<boolean> = useRef<boolean>(false);
	const board: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const sequence: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const find = (id: string | null | undefined): Session | undefined =>
		sessions.find((item: Session): boolean => item.id === id);
	const session: Session | undefined = find(params.get('sessao')) ?? find(firstId) ?? sessions[0];
	const selected: AgentCall | undefined = session?.calls.find(
		(call: AgentCall): boolean => call.id === params.get('chamada'),
	);
	const selectedId: string | null = selected?.id ?? null;

	useEffect(() => {
		if (!focusDetail.current) return;
		focusDetail.current = false;
		detail.current?.focus();
	}, [selectedId]);

	if (!session) return null;

	function update(change: (next: URLSearchParams) => void): void {
		const next: URLSearchParams = new URLSearchParams(params);
		change(next);
		setParams(next, { replace: true });
	}

	function buttonOfSelected(): HTMLElement | undefined {
		const buttons: HTMLElement[] = Array.from(
			board.current?.querySelectorAll<HTMLElement>('[data-call-id]') ?? [],
		);
		const matches: HTMLElement[] = buttons.filter(
			(button: HTMLElement): boolean => button.dataset['callId'] === selectedId,
		);
		return (
			matches.find((button: HTMLElement): boolean => button === opener.current) ?? matches[0]
		);
	}

	function close(): void {
		update((next: URLSearchParams) => next.delete('chamada'));
		(buttonOfSelected() ?? sequence.current)?.focus();
	}

	function select(id: string): void {
		if (id === selectedId) {
			update((next: URLSearchParams) => next.delete('chamada'));
			return;
		}
		opener.current =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		focusDetail.current = true;
		update((next: URLSearchParams) => next.set('chamada', id));
	}

	function choose(id: string): void {
		update((next: URLSearchParams) => {
			next.set('sessao', id);
			next.delete('chamada');
		});
	}

	const active: number = session.calls.filter(
		(call: AgentCall): boolean => call.status === 'running',
	).length;
	const lost: number = session.calls.filter(
		(call: AgentCall): boolean => call.status === 'no_signal',
	).length;

	return (
		<div ref={board} className={styles.live}>
			<h1 className={styles.hidden}>{texts.screens.live}</h1>
			<section aria-label={texts.live.bar} className={styles.bar}>
				<p className={styles.control}>
					<span className={styles.caption}>{texts.live.project}</span>
					<span className={styles.project}>{projectName}</span>
				</p>
				<div className={styles.control}>
					<label htmlFor={sessionSelect} className={styles.caption}>
						{texts.live.session}
					</label>
					<select
						id={sessionSelect}
						value={session.id}
						className={styles.select}
						onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
							choose(event.target.value)
						}
					>
						{sessions.map(({ id, startedAt }: Session) => (
							<option key={id} value={id}>
								{texts.live.sessionOption(formatStart(startedAt, now))}
							</option>
						))}
					</select>
				</div>
				<ul className={styles.counters}>
					<Counter
						value={active}
						label={texts.live.activeCount(active)}
						tone={styles.active}
						icon={<PlayIcon />}
					/>
					<Counter
						value={session.calls.length}
						label={texts.live.callCount(session.calls.length)}
					/>
					<Counter
						value={formatTokens(tokenTotal(session.tokensTotal))}
						label={texts.live.tokenCount}
					/>
					{lost > 0 ? (
						<Counter
							value={lost}
							label={texts.live.noSignalCount}
							tone={styles.lost}
							icon={<WarningIcon />}
						/>
					) : null}
				</ul>
			</section>
			<div className={styles.columns}>
				<TeamRoster roster={teamRoster(session, team)} now={now} />
				<OfficeScene session={session} team={team} />
				<div className={styles.calls}>
					<div className={styles.tabs}>
						<Tabs
							label={texts.live.calls}
							tabs={[
								{
									id: 'tree',
									label: texts.live.treeTab,
									content: (
										<CallTree
											session={session}
											now={now}
											selectedId={selectedId}
											onSelect={select}
										/>
									),
								},
								{
									id: 'sequence',
									label: texts.live.sequenceTab,
									content: (
										<CallSequence
											ref={sequence}
											session={session}
											now={now}
											selectedId={selectedId}
											onSelect={select}
										/>
									),
								},
							]}
						/>
					</div>
					{selected ? (
						<CallDetail
							ref={detail}
							session={session}
							call={selected}
							now={now}
							onClose={close}
						/>
					) : null}
				</div>
			</div>
		</div>
	);
}

function LiveSessions({
	feed,
	projectName,
}: {
	feed: LiveFeed;
	projectName: string;
}): React.JSX.Element {
	const { view, announcements: log, retry }: LiveState = useLiveSnapshot(feed);

	useEffect(() => {
		document.title = texts.app.title(texts.screens.live);
	}, []);

	function content(): React.JSX.Element {
		if (view.status === 'loading') {
			return (
				<Screen title={texts.screens.live}>
					<p role="status" className={styles.muted}>
						{texts.live.loading}
					</p>
				</Screen>
			);
		}
		if (view.status === 'error') {
			return (
				<Notice title={texts.live.errorTitle} text={texts.live.error} alert>
					<Button variant="primary" onClick={retry}>
						{texts.live.retry}
					</Button>
				</Notice>
			);
		}
		const sessions: Session[] = sessionsInProgress(view.snapshot.sessions);
		if (sessions.length === 0) {
			return (
				<Notice title={texts.live.emptyTitle} text={texts.live.empty} art={closedOffice}>
					<Link to="../historico" relative="path">
						{texts.live.seeHistory}
					</Link>
				</Notice>
			);
		}
		return <Board projectName={projectName} team={view.snapshot.team} sessions={sessions} />;
	}

	return (
		<>
			<div role="log" className={styles.hidden}>
				{log.map(({ id, agentType, status }: Announcement) => (
					<p key={id}>{announcements[status](agentType)}</p>
				))}
			</div>
			{content()}
		</>
	);
}

export function Live(): React.JSX.Element {
	const project: OpenedProject = useOutletContext<OpenedProject>();

	if (!project.live) {
		return (
			<Notice title={texts.live.unavailableTitle} text={texts.live.unavailable}>
				<Link to="../monitoramento" relative="path">
					{texts.monitoring.openMonitoring}
				</Link>
			</Notice>
		);
	}

	return <LiveSessions key={project.id} feed={project.live} projectName={project.name} />;
}
