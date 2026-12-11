import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type {
	ApplyResult,
	ChangePlan,
	FileChange,
	MonitoringInstaller,
	MonitoringProblem,
	MonitoringState,
	MonitoringStatus,
	PlanResult,
} from '../../../application/install/types';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { DiffView } from '../../kit/diff-view/diff-view';
import { StateBadge, type BadgeState } from '../../kit/state-badge/state-badge';
import { ProjectsContext } from '../../state/projects-context';
import { type ProjectView, useProject } from '../../state/use-project';
import { texts } from '../../texts';
import { Screen } from '../screen/screen';
import styles from './monitoring.module.css';

type View =
	{ status: 'loading' } | { status: 'error' } | { status: 'ready'; state: MonitoringState };
type Notice = { tone: 'success' | 'alert'; text: string } | null;
type Busy = 'planning' | 'applying' | null;
type PlanKind = ChangePlan['kind'];

interface Preview {
	plan: ChangePlan;
	deleteHistory: boolean;
}

interface FocusRequest {
	target: 'preview' | 'result';
}

const badges: Record<MonitoringStatus, BadgeState> = {
	not_installed: 'neverCalled',
	installed: 'done',
	outdated: 'noSignal',
	problem: 'noSignal',
};

function problemText(problem: MonitoringProblem): string {
	switch (problem.kind) {
		case 'invalid_settings':
			return texts.monitoring.problems.invalidSettings(problem.line);
		case 'invalid_encoding':
			return texts.monitoring.problems.invalidEncoding;
		case 'missing_hooks':
			return texts.monitoring.problems.missingHooks(problem.hooks.join(', '));
		case 'missing_collector':
			return texts.monitoring.problems.missingCollector;
		case 'unknown_collector':
			return texts.monitoring.problems.unknownCollector;
	}
}

interface StateCardProps {
	state: MonitoringState;
	showActions: boolean;
	disabled: boolean;
	onInstall: () => void;
	onRemove: () => void;
	onCheck: () => void;
}

function StateCard({
	state,
	showActions,
	disabled,
	onInstall,
	onRemove,
	onCheck,
}: StateCardProps): React.JSX.Element {
	const titleId: string = useId();
	const { status, installedVersion, appVersion, problems } = state;
	const blocked: boolean = problems.some(
		(problem: MonitoringProblem) =>
			problem.kind === 'invalid_settings' || problem.kind === 'invalid_encoding',
	);
	const installLabels: Record<MonitoringStatus, string | null> = {
		not_installed: texts.monitoring.actions.install,
		installed: null,
		outdated: texts.monitoring.actions.update,
		problem: blocked ? null : texts.monitoring.actions.repair,
	};
	const installLabel: string | null = installLabels[status];

	return (
		<Card aria-labelledby={titleId} className={styles.card}>
			<h2 id={titleId}>{texts.monitoring.stateTitle}</h2>
			<StateBadge state={badges[status]} label={texts.monitoring.statuses[status]} />
			{installedVersion ? (
				<p className={styles.muted}>
					{texts.monitoring.versions(installedVersion, appVersion)}
				</p>
			) : null}
			{problems.length > 0 ? (
				<ul className={styles.list}>
					{problems.map((problem: MonitoringProblem) => (
						<li key={problem.kind}>{problemText(problem)}</li>
					))}
				</ul>
			) : null}
			{showActions ? (
				<div className={styles.actions}>
					{installLabel ? (
						<Button variant="primary" disabled={disabled} onClick={onInstall}>
							{installLabel}
						</Button>
					) : null}
					{status !== 'not_installed' && !blocked ? (
						<Button disabled={disabled} onClick={onRemove}>
							{texts.monitoring.actions.remove}
						</Button>
					) : null}
					{blocked ? (
						<Button disabled={disabled} onClick={onCheck}>
							{texts.monitoring.checkAgain}
						</Button>
					) : null}
				</div>
			) : null}
		</Card>
	);
}

interface PreviewCardProps {
	ref: React.Ref<HTMLElement>;
	preview: Preview;
	excluded: string[];
	busy: Busy;
	onToggleLine: (line: string) => void;
	onToggleHistory: (deleteHistory: boolean) => void;
	onConfirm: (gitignoreLines: string[]) => void;
	onCancel: () => void;
}

function PreviewCard({
	ref,
	preview: { plan, deleteHistory },
	excluded,
	busy,
	onToggleLine,
	onToggleHistory,
	onConfirm,
	onCancel,
}: PreviewCardProps): React.JSX.Element {
	const titleId: string = useId();
	const filesId: string = useId();
	const selected: string[] = plan.gitignoreLines.filter(
		(line: string) => !excluded.includes(line),
	);
	const files: FileChange[] = plan.files.filter(
		(file: FileChange) => file.path !== 'agent-vision/.gitignore' || selected.length > 0,
	);
	const applying: boolean = busy === 'applying';

	return (
		<Card ref={ref} tabIndex={-1} aria-labelledby={titleId} className={styles.card}>
			<h2 id={titleId}>{texts.monitoring.previewTitles[plan.kind]}</h2>
			<div className={styles.section}>
				<h3>{texts.monitoring.settingsTitle}</h3>
				{plan.settings ? (
					<DiffView label={texts.monitoring.settingsDiff} lines={plan.settings.diff} />
				) : (
					<p className={styles.muted}>{texts.monitoring.settingsUnchanged}</p>
				)}
			</div>
			<div className={styles.section}>
				<h3 id={filesId}>{texts.monitoring.filesTitle}</h3>
				<ul aria-labelledby={filesId} className={styles.list}>
					{files.map(({ path, action }: FileChange) => (
						<li key={path}>
							{`${texts.monitoring.fileActions[action]} `}
							<span className={styles.path}>{`.claude/${path}`}</span>
						</li>
					))}
				</ul>
			</div>
			{plan.gitignoreLines.length > 0 ? (
				<fieldset className={styles.options} disabled={applying}>
					<legend>{texts.monitoring.gitignoreTitle}</legend>
					{plan.gitignoreLines.map((line: string) => (
						<label key={line} className={styles.option}>
							<input
								type="checkbox"
								checked={!excluded.includes(line)}
								onChange={() => onToggleLine(line)}
							/>
							<span className={styles.path}>{line}</span>
						</label>
					))}
				</fieldset>
			) : null}
			{plan.kind === 'remove' ? (
				<label className={styles.option}>
					<input
						type="checkbox"
						checked={deleteHistory}
						disabled={applying}
						onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
							onToggleHistory(event.target.checked)
						}
					/>
					<span>{texts.monitoring.deleteHistory}</span>
				</label>
			) : null}
			<div className={styles.actions}>
				<Button disabled={applying} onClick={onCancel}>
					{texts.monitoring.actions.cancel}
				</Button>
				<Button
					variant="primary"
					disabled={busy !== null}
					onClick={() => onConfirm(selected)}
				>
					{texts.monitoring.confirm[plan.kind]}
				</Button>
			</div>
		</Card>
	);
}

function MonitoringPanel({ installer }: { installer: MonitoringInstaller }): React.JSX.Element {
	const [view, setView] = useState<View>({ status: 'loading' });
	const [preview, setPreview] = useState<Preview | null>(null);
	const [excluded, setExcluded] = useState<string[]>([]);
	const [busy, setBusy] = useState<Busy>(null);
	const [notice, setNotice] = useState<Notice>(null);
	const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
	const previewRef: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const resultRef: React.RefObject<HTMLDivElement | null> = useRef<HTMLDivElement>(null);
	const latestRequest: React.RefObject<number> = useRef(0);

	async function reload(): Promise<MonitoringState | null> {
		try {
			const state: MonitoringState = await installer.describe();
			setView({ status: 'ready', state });
			return state;
		} catch {
			setView({ status: 'error' });
			return null;
		}
	}

	useEffect(() => {
		installer.describe().then(
			(state: MonitoringState) => setView({ status: 'ready', state }),
			() => setView({ status: 'error' }),
		);
	}, [installer]);

	useEffect(() => {
		if (!focusRequest) return;
		const target: HTMLElement | null =
			focusRequest.target === 'preview' ? previewRef.current : resultRef.current;
		target?.focus();
	}, [focusRequest]);

	function closePreview(next: Notice): void {
		setPreview(null);
		setNotice(next);
		setFocusRequest({ target: 'result' });
	}

	async function showResult(
		result: PlanResult,
		deleteHistory: boolean,
		warning: Notice,
	): Promise<void> {
		if (result.status === 'ready') {
			setPreview({ plan: result.plan, deleteHistory });
			setNotice(warning);
			return;
		}
		await reload();
		const fallback: Notice =
			result.status === 'nothing_to_do'
				? { tone: 'success', text: texts.monitoring.nothingToDo }
				: null;
		closePreview(warning ?? fallback);
	}

	const plan = (kind: PlanKind, deleteHistory: boolean): Promise<PlanResult> =>
		kind === 'remove' ? installer.planRemoval({ deleteHistory }) : installer.planInstall();

	async function requestPreview(
		kind: PlanKind,
		deleteHistory: boolean,
		moveFocus: boolean,
	): Promise<void> {
		latestRequest.current += 1;
		const request: number = latestRequest.current;
		setBusy('planning');
		setNotice(null);
		try {
			const result: PlanResult = await plan(kind, deleteHistory);
			if (request !== latestRequest.current) return;
			await showResult(result, deleteHistory, null);
			if (moveFocus && result.status === 'ready') setFocusRequest({ target: 'preview' });
		} catch {
			if (request !== latestRequest.current) return;
			closePreview({ tone: 'alert', text: texts.monitoring.readError });
		}
		setBusy(null);
	}

	async function confirm(current: Preview, gitignoreLines: string[]): Promise<void> {
		const { kind } = current.plan;
		setBusy('applying');
		setNotice(null);
		try {
			const outcome: ApplyResult = await installer.apply(current.plan, { gitignoreLines });
			if (outcome.status === 'applied') {
				setView({ status: 'ready', state: outcome.state });
				const failed: boolean = kind !== 'remove' && outcome.state.status !== 'installed';
				closePreview(
					failed
						? { tone: 'alert', text: texts.monitoring.appliedWithProblem }
						: { tone: 'success', text: texts.monitoring.applied[kind] },
				);
			} else {
				const next: PlanResult =
					kind === 'remove' ? await plan(kind, current.deleteHistory) : outcome.result;
				await reload();
				await showResult(next, current.deleteHistory, {
					tone: 'alert',
					text: texts.monitoring.settingsChanged,
				});
				if (next.status === 'ready') setFocusRequest({ target: 'preview' });
			}
		} catch {
			await reload();
			closePreview({ tone: 'alert', text: texts.monitoring.writeError });
		}
		setBusy(null);
	}

	function cancel(): void {
		latestRequest.current += 1;
		setBusy(null);
		closePreview(null);
	}

	function open(kind: PlanKind): void {
		setExcluded([]);
		void requestPreview(kind, false, true);
	}

	function check(): void {
		setNotice(null);
		void reload().then(() => setFocusRequest({ target: 'result' }));
	}

	const progress: Record<Exclude<Busy, null>, string> = {
		planning: texts.monitoring.preparing,
		applying: texts.monitoring.writing,
	};

	return (
		<div className={styles.content}>
			<div ref={resultRef} tabIndex={-1} className={styles.result}>
				<p role="status" className={styles.success}>
					{busy ? progress[busy] : notice?.tone === 'success' ? notice.text : null}
				</p>
				{notice?.tone === 'alert' ? (
					<p role="alert" className={styles.alert}>
						{notice.text}
					</p>
				) : null}
				{view.status === 'loading' ? (
					<p className={styles.muted}>{texts.monitoring.checking}</p>
				) : null}
				{view.status === 'error' ? (
					<>
						<p role="alert" className={styles.alert}>
							{texts.monitoring.readError}
						</p>
						<div className={styles.actions}>
							<Button onClick={check}>{texts.monitoring.retry}</Button>
						</div>
					</>
				) : null}
				{view.status === 'ready' ? (
					<StateCard
						state={view.state}
						showActions={preview === null}
						disabled={busy !== null}
						onInstall={() => open('install')}
						onRemove={() => open('remove')}
						onCheck={check}
					/>
				) : null}
			</div>
			{preview ? (
				<PreviewCard
					ref={previewRef}
					preview={preview}
					excluded={excluded}
					busy={busy}
					onToggleLine={(line: string) =>
						setExcluded((lines: string[]) =>
							lines.includes(line)
								? lines.filter((item: string) => item !== line)
								: [...lines, line],
						)
					}
					onToggleHistory={(deleteHistory: boolean) => {
						setPreview({ ...preview, deleteHistory });
						void requestPreview('remove', deleteHistory, false);
					}}
					onConfirm={(gitignoreLines: string[]) => void confirm(preview, gitignoreLines)}
					onCancel={cancel}
				/>
			) : null}
		</div>
	);
}

function ProjectMessage({ view }: { view: ProjectView }): React.JSX.Element | null {
	switch (view.status) {
		case 'loading':
			return <p className={styles.muted}>{texts.projects.opening}</p>;
		case 'error':
			return (
				<p role="alert" className={styles.alert}>
					{texts.projects.genericError}
				</p>
			);
		case 'access_required':
			return <p role="alert">{texts.projects.accessRequired}</p>;
		case 'not_found':
			return <p className={styles.muted}>{texts.monitoring.noProject}</p>;
		case 'ready':
			return null;
	}
}

export function Monitoring(): React.JSX.Element {
	const { id = '' } = useParams();
	const { demo } = useContext(ProjectsContext);
	const view: ProjectView = useProject(id);

	return (
		<Screen title={texts.screens.monitoring}>
			{view.status === 'ready' ? (
				<>
					<p>{texts.monitoring.project(view.project.name)}</p>
					{demo ? <p className={styles.demo}>{texts.monitoring.demoNotice}</p> : null}
					<MonitoringPanel key={id} installer={view.project.installer} />
				</>
			) : (
				<>
					<ProjectMessage view={view} />
					{view.status === 'loading' ? null : (
						<Link to="/">{texts.screens.backToProjects}</Link>
					)}
				</>
			)}
		</Screen>
	);
}
