import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useMatches, useParams } from 'react-router';
import {
	FolderMissingError,
	type OpenedProject,
	type OpenResult,
	type ProjectReauthorization,
	type SetupProject,
} from '../../../application/project-catalog';
import robotHead from '../../assets/robot-head.svg';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { ProjectRefreshContext, ProjectReopenContext } from '../../state/project-refresh-context';
import { ProjectsContext } from '../../state/projects-context';
import { type ProjectView, useProject } from '../../state/use-project';
import { useRootPicker } from '../../state/use-root-picker';
import { texts } from '../../texts';
import { RefusalAlert } from '../refusal-alert/refusal-alert';
import { Screen } from '../screen/screen';
import { UnlistButton } from '../unlist-button/unlist-button';
import styles from './project-gate.module.css';

interface StatePanelProps {
	badge?: string;
	art?: string;
	title: string;
	children: ReactNode;
}

function StatePanel({ badge, art, title, children }: StatePanelProps): React.JSX.Element {
	const titleId: string = useId();

	return (
		<Card aria-labelledby={titleId} className={styles.panel}>
			{badge ? <StateBadge state="noSignal" label={badge} /> : null}
			{art ? <img src={art} alt="" className={styles.art} /> : null}
			<h2 id={titleId} className={styles.title}>
				{title}
			</h2>
			{children}
		</Card>
	);
}

function LoadingPanel(): React.JSX.Element {
	const rows: number[] = [1, 2, 3, 4];

	return (
		<Card className={styles.panel}>
			<div role="status" className={styles.skeleton}>
				<span className={styles.hidden}>{texts.projects.opening}</span>
				<div aria-hidden="true" className={styles.row}>
					<span className={`${styles.block} ${styles.avatar}`} />
					<span className={styles.lines}>
						<span className={`${styles.block} ${styles.heading}`} />
						<span className={`${styles.block} ${styles.subheading}`} />
					</span>
				</div>
				<span aria-hidden="true" className={`${styles.block} ${styles.bar}`} />
				{rows.map((row: number) => (
					<div key={row} aria-hidden="true" className={styles.row}>
						<span className={`${styles.block} ${styles.icon}`} />
						<span className={`${styles.block} ${styles.line}`} />
						<span className={`${styles.block} ${styles.value}`} />
					</div>
				))}
			</div>
		</Card>
	);
}

interface ExpiredPanelProps {
	reauthorization: ProjectReauthorization;
	onChanged: () => void;
}

function ExpiredPanel({ reauthorization, onChanged }: ExpiredPanelProps): React.JSX.Element {
	const [failed, setFailed] = useState<boolean>(false);
	const busy: React.RefObject<boolean> = useRef(false);

	async function authorize(): Promise<void> {
		if (busy.current) return;
		busy.current = true;
		setFailed(false);
		try {
			if (await reauthorization.confirm()) onChanged();
		} catch (error) {
			if (error instanceof FolderMissingError) onChanged();
			else setFailed(true);
		}
		busy.current = false;
	}

	return (
		<StatePanel
			badge={texts.projects.statuses.accessExpired}
			title={texts.projects.expiredTitle}
		>
			<p role="alert" className={styles.text}>
				{texts.projects.expiredText(reauthorization.name)}
			</p>
			{failed ? (
				<p role="alert" className={styles.alert}>
					{texts.projects.genericError}
				</p>
			) : null}
			<Button variant="primary" onClick={() => void authorize()}>
				{texts.projects.reauthorize}
			</Button>
		</StatePanel>
	);
}

interface SetupPanelProps {
	id: string;
	name: string;
	target: SetupProject;
	title: string;
	badge?: string;
	text?: string;
	action: string;
}

function SetupPanel({
	id,
	name,
	target,
	title,
	badge,
	text,
	action,
}: SetupPanelProps): React.JSX.Element {
	const { refusal, pick } = useRootPicker();

	return (
		<StatePanel {...(badge ? { badge } : {})} title={title}>
			{text ? (
				<p role="alert" className={styles.text}>
					{text}
				</p>
			) : null}
			<RefusalAlert refusal={refusal} />
			<div className={styles.actions}>
				<Button variant="primary" onClick={() => pick(target, 'install')}>
					{action}
				</Button>
				<UnlistButton id={id} name={name} />
			</div>
		</StatePanel>
	);
}

type BlockedView = Exclude<ProjectView, { status: 'ready' }>;

interface BlockedPanelProps {
	id: string;
	view: BlockedView;
	onRetry: () => void;
}

function BlockedPanel({ id, view, onRetry }: BlockedPanelProps): React.JSX.Element {
	switch (view.status) {
		case 'loading':
			return <LoadingPanel />;
		case 'error':
			return (
				<StatePanel
					badge={texts.projects.statuses.readError}
					title={texts.projects.errorTitle}
				>
					<p role="alert" className={styles.text}>
						{texts.projects.genericError}
					</p>
					<Button variant="primary" onClick={onRetry}>
						{texts.projects.retry}
					</Button>
				</StatePanel>
			);
		case 'access_required':
			return <ExpiredPanel reauthorization={view.reauthorization} onChanged={onRetry} />;
		case 'folder_missing':
			return (
				<SetupPanel
					id={id}
					name={view.name}
					target={view.target}
					badge={texts.projects.statuses.folderMissing}
					title={texts.projects.missingTitle}
					text={texts.projects.missingText(view.name)}
					action={texts.projects.configureAgain}
				/>
			);
		case 'setup_required':
			return view.reason === 'old_access' ? (
				<SetupPanel
					id={id}
					name={view.name}
					target={view.target}
					title={texts.projects.oldAccessTitle}
					text={texts.projects.oldAccessText(view.name)}
					action={texts.projects.configure}
				/>
			) : (
				<SetupPanel
					id={id}
					name={view.name}
					target={view.target}
					title={texts.projects.unconfiguredTitle}
					action={texts.projects.configure}
				/>
			);
		case 'not_found':
			return (
				<StatePanel art={robotHead} title={texts.projects.notFoundTitle}>
					<p className={styles.text}>{texts.projects.notFound}</p>
					<Link to="/" className={styles.primaryLink}>
						{texts.screens.backToProjects}
					</Link>
				</StatePanel>
			);
	}
}

interface Refreshed {
	attempt: number;
	project: OpenedProject;
}

function Gate({ id }: { id: string }): React.JSX.Element {
	const { catalog } = useContext(ProjectsContext);
	const [attempt, setAttempt] = useState<number>(0);
	const [refreshed, setRefreshed] = useState<Refreshed | null>(null);
	const view: ProjectView = useProject(id, attempt);
	const handle: unknown = useMatches().at(-1)?.handle;
	const title: string = typeof handle === 'string' ? handle : '';
	const container: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);

	useEffect(() => {
		catalog?.markOpened(id).catch((): undefined => undefined);
	}, [catalog, id]);

	useEffect(() => {
		if (attempt > 0) container.current?.focus();
	}, [attempt]);

	const retry = (): void => setAttempt((count: number) => count + 1);
	const project: OpenedProject | null =
		view.status !== 'ready'
			? null
			: refreshed?.attempt === attempt
				? refreshed.project
				: view.project;

	function refresh(): void {
		if (!catalog || view.status !== 'ready') return;
		const { live } = view.project;
		catalog.open(id).then((result: OpenResult) => {
			if (result.status === 'ready') {
				setRefreshed({ attempt, project: { ...result.project, live } });
			} else retry();
		}, retry);
	}

	return (
		<div ref={container} tabIndex={-1}>
			{project ? (
				<ProjectReopenContext value={retry}>
					<ProjectRefreshContext value={refresh}>
						<Outlet context={project} />
					</ProjectRefreshContext>
				</ProjectReopenContext>
			) : view.status === 'ready' ? null : (
				<Screen title={title}>
					<BlockedPanel id={id} view={view} onRetry={retry} />
					{view.status === 'not_found' ? null : (
						<Link to="/" className={styles.back}>
							{texts.screens.backToProjects}
						</Link>
					)}
				</Screen>
			)}
		</div>
	);
}

export function ProjectGate(): React.JSX.Element {
	const { id = '' } = useParams();
	return <Gate key={id} id={id} />;
}
