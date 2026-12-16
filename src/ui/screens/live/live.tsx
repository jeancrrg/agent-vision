import { useContext, useEffect, useId, useRef, useState } from 'react';
import {
	Link,
	useNavigate,
	useOutletContext,
	useSearchParams,
	type SetURLSearchParams,
} from 'react-router';
import type { LiveFeed } from '../../../application/live-feed';
import type {
	OpenedProject,
	ProjectCatalog,
	ProjectEntry,
} from '../../../application/project-catalog';
import {
	selectableSessions,
	sessionsInProgress,
	type AgentCall,
	type CallStatus,
	type Session,
} from '../../../domain/session';
import { teamRoster, type Roster } from '../../../domain/team-roster';
import closedOffice from '../../assets/closed-office.svg';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import type { SelectOption } from '../../kit/select-field/select-field';
import { Tabs } from '../../kit/tabs/tabs';
import { OfficeScene } from '../../scene/office-scene/office-scene';
import { ProjectsContext } from '../../state/projects-context';
import { type Announcement, type LiveState, useLiveSnapshot } from '../../state/use-live-snapshot';
import { useNow } from '../../state/use-now';
import { texts } from '../../texts';
import { ActivityFeed } from '../../viz/activity-feed/activity-feed';
import { CallPopover } from '../../viz/call-popover/call-popover';
import { CallSequence } from '../../viz/call-sequence/call-sequence';
import { CallTree } from '../../viz/call-tree/call-tree';
import { FilterBar } from '../../viz/filter-bar/filter-bar';
import { FinishToast } from '../../viz/finish-toast/finish-toast';
import { TeamRoster, type RosterFilter } from '../../viz/team-roster/team-roster';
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

const filterParams: Record<RosterFilter, string> = {
	active: 'ativos',
	noSignal: 'sem-sinal',
};

function filterOf(value: string | null): RosterFilter | null {
	if (value === filterParams.active) return 'active';
	if (value === filterParams.noSignal) return 'noSignal';
	return null;
}

function useProjectOptions(current: ProjectEntry): readonly SelectOption[] {
	const { catalog, demo } = useContext(ProjectsContext);
	const [listed, setListed] = useState<readonly ProjectEntry[]>([]);

	useEffect(() => {
		let mounted: boolean = true;
		const source: ProjectCatalog | undefined = catalog;
		source
			?.list()
			.then((entries: ProjectEntry[]): void => {
				if (mounted) setListed(entries);
			})
			.catch((): undefined => undefined);
		return (): void => {
			mounted = false;
		};
	}, [catalog]);

	const entries: readonly ProjectEntry[] = demo ? [...listed, demo] : listed;
	const known: boolean = entries.some((entry: ProjectEntry): boolean => entry.id === current.id);
	return (known ? entries : [current, ...entries]).map(
		({ id, name }: ProjectEntry): SelectOption => ({ id, label: name }),
	);
}

interface BoardProps {
	project: ProjectEntry;
	team: readonly string[];
	sessions: readonly Session[];
	now: Date;
}

function Board({ project, team, sessions, now }: BoardProps): React.JSX.Element | null {
	const [params, setParams]: [URLSearchParams, SetURLSearchParams] = useSearchParams();
	const [firstId] = useState<string | undefined>(sessions[0]?.id);
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const projects: readonly SelectOption[] = useProjectOptions(project);
	const stage: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const opener: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const board: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const panel: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const sequence: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const find = (id: string | null | undefined): Session | undefined =>
		sessions.find((item: Session): boolean => item.id === id);
	const session: Session | undefined = find(params.get('sessao')) ?? find(firstId) ?? sessions[0];
	const selected: AgentCall | undefined = session?.calls.find(
		(call: AgentCall): boolean => call.id === params.get('chamada'),
	);
	const selectedId: string | null = selected?.id ?? null;

	if (!session) return null;

	function update(change: (next: URLSearchParams) => void): void {
		const next: URLSearchParams = new URLSearchParams(params);
		change(next);
		setParams(next, { replace: true });
	}

	function triggerOf(callId: string): HTMLElement | null {
		const buttons: HTMLElement[] = Array.from(
			board.current?.querySelectorAll<HTMLElement>('[data-call-id]') ?? [],
		);
		const matches: HTMLElement[] = buttons.filter(
			(button: HTMLElement): boolean => button.dataset['callId'] === callId,
		);
		return (
			matches.find((button: HTMLElement): boolean => button === opener.current) ??
			matches.find(
				(button: HTMLElement): boolean => panel.current?.contains(button) === true,
			) ??
			matches[0] ??
			sequence.current ??
			stage.current
		);
	}

	function close(): void {
		update((next: URLSearchParams) => next.delete('chamada'));
	}

	function select(id: string): void {
		if (id === selectedId) {
			update((next: URLSearchParams) => next.delete('chamada'));
			return;
		}
		opener.current =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		update((next: URLSearchParams) => next.set('chamada', id));
	}

	function choose(id: string): void {
		update((next: URLSearchParams) => {
			next.set('sessao', id);
			next.delete('chamada');
		});
	}

	const roster: Roster = teamRoster(session, team);
	const filter: RosterFilter | null = filterOf(params.get('filtro'));

	function applyFilter(next: RosterFilter | null): void {
		update((changed: URLSearchParams) => {
			if (next === null) changed.delete('filtro');
			else changed.set('filtro', filterParams[next]);
		});
	}

	function openProject(id: string): void {
		void navigate(`/p/${id}/ao-vivo`);
	}

	return (
		<div ref={board} className={styles.live}>
			<h1 className={styles.hidden}>{texts.screens.live}</h1>
			<FilterBar
				projectId={project.id}
				projects={projects}
				sessions={sessions}
				session={session}
				roster={roster}
				now={now}
				filter={filter}
				onProject={openProject}
				onSession={choose}
				onFilter={applyFilter}
			/>
			<div className={styles.columns}>
				<TeamRoster
					roster={roster}
					now={now}
					lastEventAt={session.lastEventAt}
					filter={filter}
					selectedAgent={selected?.agentType ?? null}
					onSelect={select}
				/>
				<div className={styles.center}>
					<div ref={stage} tabIndex={-1} className={styles.stage}>
						<OfficeScene session={session} team={team} />
						<FinishToast session={session} onFocusLost={() => stage.current?.focus()} />
					</div>
					<ActivityFeed session={session} selectedId={selectedId} onSelect={select} />
				</div>
				<div ref={panel} className={styles.calls}>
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
											roster={roster}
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
				</div>
			</div>
			{selected ? (
				<CallPopover
					key={selected.id}
					session={session}
					call={selected}
					now={now}
					findTrigger={triggerOf}
					onClose={close}
				/>
			) : null}
		</div>
	);
}

function LiveSessions({
	feed,
	project,
}: {
	feed: LiveFeed;
	project: ProjectEntry;
}): React.JSX.Element {
	const now: Date = useNow(CLOCK_MS);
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
		if (sessionsInProgress(view.snapshot.sessions).length === 0) {
			return (
				<Notice title={texts.live.emptyTitle} text={texts.live.empty} art={closedOffice}>
					<Link to="../historico" relative="path">
						{texts.live.seeHistory}
					</Link>
				</Notice>
			);
		}
		return (
			<Board
				project={project}
				team={view.snapshot.team}
				sessions={selectableSessions(view.snapshot.sessions, now)}
				now={now}
			/>
		);
	}

	return (
		<>
			<div role="log" aria-live="polite" className={styles.hidden}>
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

	return <LiveSessions key={project.id} feed={project.live} project={project} />;
}
