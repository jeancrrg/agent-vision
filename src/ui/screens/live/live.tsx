import { useContext, useEffect, useId, useRef, useState } from 'react';
import {
	Link,
	useNavigate,
	useOutletContext,
	useSearchParams,
	type SetURLSearchParams,
} from 'react-router';
import type { LiveFeed } from '../../../application/live-feed';
import type { Monitoring } from '../../../application/monitoring';
import type {
	OpenedProject,
	ProjectCatalog,
	ProjectEntry,
} from '../../../application/project-catalog';
import {
	currentSession,
	selectableSessions,
	sessionsInProgress,
	type AgentCall,
	type CallStatus,
	type Session,
	type SessionChoice,
} from '../../../domain/session';
import { teamRoster, type Roster } from '../../../domain/team-roster';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import type { SelectOption } from '../../kit/select-field/select-field';
import { Tabs } from '../../kit/tabs/tabs';
import { OfficeScene } from '../../scene/office-scene/office-scene';
import { ProjectReopenContext } from '../../state/project-refresh-context';
import { ProjectsContext } from '../../state/projects-context';
import { type Announcement, type LiveState, useLiveSnapshot } from '../../state/use-live-snapshot';
import { useNow } from '../../state/use-now';
import { useDocumentTitle } from '../../state/use-document-title';
import { formatTime, orchestratorName } from '../../format';
import { texts } from '../../texts';
import { ActivityFeed } from '../../viz/activity-feed/activity-feed';
import { CallPopover } from '../../viz/call-popover/call-popover';
import { CallSequence } from '../../viz/call-sequence/call-sequence';
import { CallTree } from '../../viz/call-tree/call-tree';
import { FilterBar } from '../../viz/filter-bar/filter-bar';
import { FinishToast } from '../../viz/finish-toast/finish-toast';
import { TeamRoster, type RosterFilter } from '../../viz/team-roster/team-roster';
import { CollectorNotices } from '../collector-notices/collector-notices';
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
	alert?: boolean;
	banners?: React.ReactNode;
	children?: React.ReactNode;
}

function Notice({ title, text, alert, banners, children }: NoticeProps): React.JSX.Element {
	const titleId: string = useId();

	return (
		<Screen title={texts.screens.live}>
			{banners}
			<Card aria-labelledby={titleId} className={styles.notice}>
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

type AutoChoice = SessionChoice & { startedAt: string };

function useShownSession(
	sessions: readonly Session[],
	sessionId: string | null,
	team: string | null,
): { session: Session | undefined; announcement: string } {
	const [auto, setAuto] = useState<AutoChoice | null>(null);
	const [announcement, setAnnouncement] = useState<string>('');
	const picked: Session | undefined = sessions.find(
		(item: Session): boolean => item.id === sessionId,
	);
	if (picked) {
		if (auto) setAuto(null);
		return { session: picked, announcement };
	}
	const ofTeam: Session[] = sessions.filter(
		(item: Session): boolean => orchestratorName(item) === team,
	);
	const pool: readonly Session[] = ofTeam.length > 0 ? ofTeam : sessions;
	const next: SessionChoice | null = currentSession(pool, auto);
	const session: Session | undefined = pool.find(
		(item: Session): boolean => item.id === next?.id,
	);
	if (session && session.id !== auto?.id) {
		setAuto({ id: session.id, byUser: false, startedAt: session.startedAt });
		if (auto && session.status === 'active') {
			setAnnouncement(
				texts.live.sessionSwitched(
					formatTime(auto.startedAt),
					formatTime(session.startedAt),
					orchestratorName(session),
				),
			);
		}
	}
	return { session, announcement };
}

interface BoardProps {
	project: ProjectEntry;
	sessions: readonly Session[];
	now: Date;
	notices: React.ReactNode;
	emptyText: string | undefined;
	onSwitched: (announcement: string) => void;
}

function Board({
	project,
	sessions,
	now,
	notices,
	emptyText,
	onSwitched,
}: BoardProps): React.JSX.Element | null {
	const [params, setParams]: [URLSearchParams, SetURLSearchParams] = useSearchParams();
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const projects: readonly SelectOption[] = useProjectOptions(project);
	const stage: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const opener: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const board: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const panel: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const sequence: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const { session, announcement } = useShownSession(
		sessions,
		params.get('sessao'),
		params.get('time'),
	);
	useEffect(() => {
		if (announcement) onSwitched(announcement);
	}, [announcement, onSwitched]);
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
		const chosen: Session | undefined = sessions.find(
			(item: Session): boolean => item.id === id,
		);
		if (!chosen) return;
		update((next: URLSearchParams) => {
			next.set('time', orchestratorName(chosen));
			next.set('sessao', chosen.id);
			next.delete('chamada');
		});
	}

	function chooseTeam(team: string): void {
		const ofTeam: Session[] = sessions.filter(
			(item: Session): boolean => orchestratorName(item) === team,
		);
		const latest: SessionChoice | null = currentSession(ofTeam, null);
		if (latest) choose(latest.id);
	}

	const roster: Roster = teamRoster(session);
	const idle: boolean = sessionsInProgress(sessions).length === 0;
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
			{notices}
			<FilterBar
				projectId={project.id}
				projects={projects}
				sessions={sessions}
				session={session}
				roster={roster}
				now={now}
				filter={filter}
				onProject={openProject}
				onTeam={chooseTeam}
				onSession={choose}
				onFilter={applyFilter}
			/>
			<div className={styles.columns}>
				<TeamRoster
					roster={roster}
					now={now}
					orchestratorName={orchestratorName(session)}
					lastEventAt={session.lastEventAt}
					filter={filter}
					selectedAgent={selected?.agentType ?? null}
					onSelect={select}
				/>
				<div className={styles.center}>
					<div ref={stage} tabIndex={-1} className={styles.stage}>
						<OfficeScene session={session} lightsOff={idle} emptyText={emptyText}>
							<Link to="/">{texts.live.changeProject}</Link>
						</OfficeScene>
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

function blockedEmptyText({ status, collectorAlert }: Monitoring): string | undefined {
	if (status === 'not_configured') return texts.live.emptyNotConfigured;
	if (collectorAlert === 'missing_collector') {
		return status === 'stale_app'
			? texts.live.emptyMissingCollectorStale
			: texts.live.emptyMissingCollector;
	}
	return undefined;
}

function LiveSessions({
	feed,
	project,
}: {
	feed: LiveFeed;
	project: OpenedProject;
}): React.JSX.Element {
	const now: Date = useNow(CLOCK_MS);
	const { view, announcements: log, retry }: LiveState = useLiveSnapshot(feed);

	useDocumentTitle(texts.screens.live);
	const reopen: () => void = useContext(ProjectReopenContext);
	const emptyText: string | undefined = blockedEmptyText(project.monitoring);
	const [switched, setSwitched] = useState<string>('');

	const skipped: boolean = view.status === 'ready' && view.snapshot.skippedFiles > 0;
	const notices: React.JSX.Element = (
		<div className={styles.banners}>
			<CollectorNotices project={project} showUnconfigured />
			{skipped ? <p className={styles.skipped}>{texts.live.skippedFiles}</p> : null}
		</div>
	);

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
				<Notice
					title={texts.live.errorTitle}
					text={texts.live.error}
					banners={notices}
					alert
				>
					<Button variant="primary" onClick={retry}>
						{texts.live.retry}
					</Button>
					<Button onClick={reopen}>{texts.live.reopen}</Button>
				</Notice>
			);
		}
		const sessions: Session[] = selectableSessions(view.snapshot.sessions, now);
		if (sessions.length === 0) {
			return (
				<div className={styles.live}>
					<h1 className={styles.hidden}>{texts.screens.live}</h1>
					{notices}
					<div className={styles.stage}>
						<OfficeScene session={null} emptyText={emptyText}>
							{emptyText ? null : <p>{texts.live.notShowingUp}</p>}
							<Link to="/">{texts.live.changeProject}</Link>
						</OfficeScene>
					</div>
				</div>
			);
		}
		return (
			<Board
				project={project}
				sessions={sessions}
				now={now}
				notices={notices}
				emptyText={emptyText}
				onSwitched={setSwitched}
			/>
		);
	}

	return (
		<>
			<div role="log" aria-live="polite" className={styles.hidden}>
				{log.map(({ id, agentType, status }: Announcement) => (
					<p key={id}>{announcements[status](agentType)}</p>
				))}
				{switched ? <p key="switched">{switched}</p> : null}
			</div>
			<p role="status" className={styles.hidden}>
				{skipped ? texts.live.skippedFiles : null}
			</p>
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
					{texts.projects.settings}
				</Link>
			</Notice>
		);
	}

	return <LiveSessions key={project.id} feed={project.live} project={project} />;
}
