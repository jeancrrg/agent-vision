import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import type {
	ApplyResult,
	ListedProject,
	PreviewFile,
	ProjectSetup,
	SetupPlanResult,
	SetupPreview,
} from '../../../application/project-catalog';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { DiffView } from '../../kit/diff-view/diff-view';
import { ProjectsContext } from '../../state/projects-context';
import { SetupContext, type PendingSetup, type SetupMode } from '../../state/setup-context';
import { inMode } from '../../setup-copy';
import { texts } from '../../texts';
import { Screen } from '../screen/screen';
import { UnlistButton } from '../unlist-button/unlist-button';
import styles from './setup.module.css';

const SETTINGS_PATH: string = '.claude/settings.local.json';
const BACKUP_PATH: string = 'agent-vision/settings.local.json.bak';

type Block =
	| Exclude<SetupPlanResult, { status: 'ready' }>
	| Exclude<ApplyResult, { status: 'applied' | 'access_denied' | 'settings_changed' }>
	| { status: 'failed' };

interface Explained {
	title?: string;
	text: string;
	backup: boolean;
}

function explain(block: Block, mode: SetupMode, setup: ProjectSetup): Explained {
	const said = (text: string): string => inMode(text, mode);
	switch (block.status) {
		case 'invalid_settings':
			return {
				text: said(texts.setup.invalidSettings(block.line, block.message)),
				backup: false,
			};
		case 'invalid_encoding':
			return { text: said(texts.setup.invalidEncoding), backup: false };
		case 'foreign_content':
			return {
				text: said(texts.setup.foreignContent(block.names.join(', '))),
				backup: false,
			};
		case 'other_folder':
			return {
				text: said(texts.setup.otherFolder(setup.project?.name ?? setup.folderName)),
				backup: false,
			};
		case 'backup_exists':
			return {
				title: texts.setup.backupTitle,
				text: said(texts.setup.backupExists),
				backup: true,
			};
		case 'verification_failed':
			return {
				title: texts.setup.unverifiedTitle,
				text: texts.setup.unverified(block.path),
				backup: block.backupKept,
			};
		case 'incomplete':
			return {
				text:
					mode === 'remove'
						? texts.setup.incompleteRemoval
						: texts.setup.incompleteInstall,
				backup: block.backupKept,
			};
		case 'stale_app':
			return { title: texts.setup.staleTitle, text: said(texts.setup.stale), backup: false };
		case 'failed':
			return { text: texts.projects.genericError, backup: false };
	}
}

function CopyPath(): React.JSX.Element {
	const [feedback, setFeedback] = useState<string>('');

	function copy(): void {
		navigator.clipboard.writeText(BACKUP_PATH).then(
			() => setFeedback(texts.setup.copied),
			() => setFeedback(texts.setup.copyFailed),
		);
	}

	return (
		<>
			<Button onClick={copy}>{texts.kit.copyPath}</Button>
			<span role="status">{feedback}</span>
		</>
	);
}

interface BlockedProps {
	block: Block;
	mode: SetupMode;
	setup: ProjectSetup;
	onRetry: () => void;
	onCancel: () => void;
}

function Blocked({ block, mode, setup, onRetry, onCancel }: BlockedProps): React.JSX.Element {
	const titleId: string = useId();
	const ref: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const { title, text, backup }: Explained = explain(block, mode, setup);
	const stale: boolean = block.status === 'stale_app';
	const keptNote: boolean = backup && block.status !== 'backup_exists';

	useEffect(() => {
		ref.current?.focus();
	}, [block]);

	return (
		<Card
			ref={ref}
			tabIndex={-1}
			aria-labelledby={title ? titleId : undefined}
			className={`${styles.card} ${styles.blocked}`}
		>
			{title ? <h2 id={titleId}>{title}</h2> : null}
			<div role="alert" className={styles.section}>
				<p>{text}</p>
				{keptNote ? <p>{texts.setup.backupKept}</p> : null}
				{keptNote && block.status === 'incomplete' && mode === 'remove' ? (
					<p>{texts.setup.checkBackupBeforeRetry}</p>
				) : null}
			</div>
			<div className={styles.actions}>
				{stale ? (
					<>
						<Button variant="primary" onClick={() => window.location.reload()}>
							{texts.setup.reload}
						</Button>
						{setup.project ? (
							<UnlistButton id={setup.project.id} name={setup.project.name} />
						) : (
							<Button onClick={onCancel}>{texts.setup.cancel}</Button>
						)}
					</>
				) : (
					<>
						{backup ? <CopyPath /> : null}
						<Button variant="primary" onClick={onRetry}>
							{texts.setup.retry}
						</Button>
						<Button onClick={onCancel}>{texts.setup.cancel}</Button>
					</>
				)}
			</div>
		</Card>
	);
}

function FileList({ files }: { files: PreviewFile[] }): React.JSX.Element {
	const id: string = useId();
	const actions: PreviewFile['action'][] = ['create', 'update', 'delete'];

	return (
		<>
			{actions.map((action: PreviewFile['action']) => {
				const listed: PreviewFile[] = files.filter(
					(file: PreviewFile) => file.action === action,
				);
				if (listed.length === 0) return null;
				return (
					<div key={action} className={styles.section}>
						<h3 id={`${id}-${action}`}>{texts.setup.fileTitles[action]}</h3>
						<ul aria-labelledby={`${id}-${action}`} className={styles.list}>
							{listed.map(({ path }: PreviewFile) => (
								<li key={path}>
									{`${texts.setup.fileActions[action]} `}
									<span className={styles.path}>{path}</span>
								</li>
							))}
						</ul>
					</div>
				);
			})}
		</>
	);
}

function Lines({
	title,
	kind,
	lines,
}: {
	title: string;
	kind: 'added' | 'removed';
	lines: string[];
}): React.JSX.Element | null {
	if (lines.length === 0) return null;

	return (
		<div className={styles.section}>
			<h3>{title}</h3>
			<DiffView label={title} lines={lines.map((text: string) => ({ kind, text }))} />
		</div>
	);
}

function InstallNotes({ files }: { files: PreviewFile[] }): React.JSX.Element {
	const copies: boolean = files.some(
		(file: PreviewFile) => file.path === SETTINGS_PATH && file.action === 'update',
	);
	const notes: string[] = [
		texts.setup.hooksNote,
		texts.setup.denyNote,
		...(copies ? [texts.setup.backupNote] : []),
		texts.setup.gitNote,
		texts.setup.descriptionNote,
		texts.setup.windowsNote,
		texts.setup.permissionNote,
	];

	return (
		<div className={styles.notes}>
			{notes.map((note: string) => (
				<p key={note}>{note}</p>
			))}
		</div>
	);
}

interface Done {
	kind: 'installed' | 'removed';
	id: string | null;
	added: string | null;
}

function Conclusion({ done }: { done: Done }): React.JSX.Element {
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const titleId: string = useId();
	const titleRef: React.RefObject<HTMLHeadingElement | null> = useRef<HTMLHeadingElement>(null);
	const [announcement, setAnnouncement] = useState<string>('');
	const installed: boolean = done.kind === 'installed';

	useEffect(() => {
		titleRef.current?.focus();
	}, []);

	useEffect(() => {
		if (done.added === null) return;
		const timer: number = window.setTimeout(
			() => setAnnouncement(texts.projects.added(done.added ?? '')),
			0,
		);
		return (): void => window.clearTimeout(timer);
	}, [done.added]);

	const live: string = done.id === null ? '/' : `/p/${encodeURIComponent(done.id)}/ao-vivo`;

	return (
		<Card aria-labelledby={titleId} className={styles.card}>
			<h2 id={titleId} ref={titleRef} tabIndex={-1}>
				{installed ? texts.setup.doneTitle : texts.projects.settings}
			</h2>
			{installed ? (
				<>
					<p>{texts.setup.doneText}</p>
					<p>{texts.setup.windowsNote}</p>
				</>
			) : (
				<p>{texts.setup.removedKeepingHistory}</p>
			)}
			<p role="status" className={styles.announcement}>
				{announcement}
			</p>
			<div className={styles.actions}>
				<Button variant="primary" onClick={() => void navigate(live)}>
					{texts.projects.openLive}
				</Button>
				<Button
					onClick={() =>
						void navigate('/', {
							state: done.added === null ? null : { notice: announcement },
						})
					}
				>
					{texts.setup.backToProjects}
				</Button>
			</div>
		</Card>
	);
}

function SetupFlow({ pending }: { pending: PendingSetup }): React.JSX.Element {
	const { setup, mode, origin }: PendingSetup = pending;
	const { catalog } = useContext(ProjectsContext);
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const removing: boolean = mode === 'remove';
	const [preview, setPreview] = useState<SetupPreview | null>(null);
	const [block, setBlock] = useState<Block | null>(null);
	const [planning, setPlanning] = useState<boolean>(true);
	const [applying, setApplying] = useState<boolean>(false);
	const [deleteHistory, setDeleteHistory] = useState<boolean>(false);
	const [name, setName] = useState<string>(setup.folderName);
	const [nameMissing, setNameMissing] = useState<boolean>(false);
	const [changed, setChanged] = useState<number>(0);
	const [done, setDone] = useState<Done | null>(null);
	const [denied, setDenied] = useState<number>(0);
	const latest: React.RefObject<number> = useRef(0);
	const queue: React.RefObject<Promise<unknown>> = useRef<Promise<unknown>>(Promise.resolve());
	const busy: React.RefObject<boolean> = useRef(false);
	const listedBefore: React.RefObject<ReadonlySet<string>> = useRef<ReadonlySet<string>>(
		new Set<string>(),
	);
	const previewRef: React.RefObject<HTMLElement | null> = useRef<HTMLElement>(null);
	const nameRef: React.RefObject<HTMLInputElement | null> = useRef<HTMLInputElement>(null);
	const alertRef: React.RefObject<HTMLParagraphElement | null> =
		useRef<HTMLParagraphElement>(null);
	const confirmRef: React.RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const titleId: string = useId();
	const nameId: string = useId();
	const nameErrorId: string = useId();
	const eraseId: string = useId();
	const isNew: boolean = setup.project === null;

	function run(erase: boolean): void {
		latest.current += 1;
		const request: number = latest.current;
		const planned: Promise<SetupPlanResult> = queue.current.then(() =>
			removing ? setup.planRemoval({ deleteHistory: erase }) : setup.planInstall(),
		);
		queue.current = planned.catch((): undefined => undefined);
		const settle = (next: SetupPreview | null, refused: Block | null): void => {
			if (request !== latest.current) return;
			setPreview(next);
			setBlock(refused);
			setPlanning(false);
		};
		planned.then(
			(result: SetupPlanResult) =>
				result.status === 'ready' ? settle(result.preview, null) : settle(null, result),
			() => settle(null, { status: 'failed' }),
		);
	}

	useEffect(() => {
		run(false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (!isNew) return;
		catalog?.list().then(
			(entries: ListedProject[]) => {
				listedBefore.current = new Set<string>(
					entries.map((entry: ListedProject) => entry.id),
				);
			},
			(): undefined => undefined,
		);
	}, [catalog, isNew]);

	const ready: boolean = preview !== null;

	useEffect(() => {
		if (ready && changed === 0) previewRef.current?.focus();
	}, [ready, changed]);

	useEffect(() => {
		if (changed > 0) alertRef.current?.focus();
	}, [changed]);

	useEffect(() => {
		if (denied > 0) confirmRef.current?.focus();
	}, [denied]);

	async function addedId(): Promise<string | null> {
		try {
			const entries: ListedProject[] = (await catalog?.list()) ?? [];
			const added: ListedProject | undefined = entries.find(
				(entry: ListedProject) => !listedBefore.current.has(entry.id),
			);
			return added?.id ?? entries.at(-1)?.id ?? null;
		} catch {
			return null;
		}
	}

	async function finish(chosen: string, unchanged: boolean): Promise<void> {
		if (removing) {
			if (deleteHistory) {
				await navigate('/', { state: { notice: texts.projects.removed } });
				return;
			}
			setDone({ kind: 'removed', id: setup.project?.id ?? null, added: null });
			return;
		}
		if (setup.project && unchanged) {
			await navigate(`/p/${encodeURIComponent(setup.project.id)}/ao-vivo`);
			return;
		}
		setDone(
			setup.project
				? { kind: 'installed', id: setup.project.id, added: null }
				: { kind: 'installed', id: await addedId(), added: chosen },
		);
	}

	function retry(): void {
		setBlock(null);
		setPlanning(true);
		run(deleteHistory);
	}

	function apply(): void {
		if (!preview || planning || busy.current) return;
		const chosen: string = setup.project?.name ?? name.trim();
		if (chosen === '') {
			setNameMissing(true);
			nameRef.current?.focus();
			return;
		}
		busy.current = true;
		setApplying(true);
		setChanged(0);
		const unchanged: boolean = preview.kind === 'nothing_to_do';
		let refused: boolean = false;
		setup
			.apply(chosen)
			.then(
				async (result: ApplyResult) => {
					if (result.status === 'applied') return finish(chosen, unchanged);
					if (result.status === 'access_denied') {
						refused = true;
						return;
					}
					setPreview(null);
					if (result.status === 'settings_changed') {
						setChanged((count: number) => count + 1);
						setPlanning(true);
						run(deleteHistory);
						return;
					}
					setBlock(result);
				},
				() => {
					setPreview(null);
					setBlock({ status: 'failed' });
				},
			)
			.finally(() => {
				busy.current = false;
				setApplying(false);
				if (refused) setDenied((count: number) => count + 1);
			});
	}

	const cancel = (): void => void navigate(origin);

	if (done) return <Conclusion done={done} />;

	const nothing: boolean = !removing && preview?.kind === 'nothing_to_do';
	const unconfigured: boolean =
		preview?.files.some(
			(file: PreviewFile) => file.path === SETTINGS_PATH && file.action === 'create',
		) ?? false;
	const progress: string | null = applying
		? removing
			? texts.setup.removing
			: texts.setup.configuring
		: planning
			? texts.setup.preparing
			: null;

	const confirmLabel: string = removing
		? texts.setup.remove
		: !nothing
			? texts.setup.configure
			: isNew
				? texts.setup.addToList
				: texts.projects.openLive;

	return (
		<>
			<p role="status" className={styles.progress}>
				{progress}
			</p>
			{changed > 0 ? (
				<p ref={alertRef} role="alert" tabIndex={-1} className={styles.alert}>
					{texts.setup.settingsChanged}
				</p>
			) : null}
			{block ? (
				<Blocked
					block={block}
					mode={mode}
					setup={setup}
					onRetry={retry}
					onCancel={cancel}
				/>
			) : null}
			{preview ? (
				<Card
					ref={previewRef}
					tabIndex={-1}
					aria-labelledby={titleId}
					className={styles.card}
				>
					<h2 id={titleId}>
						{removing ? texts.setup.removalTitle : texts.setup.previewTitle}
					</h2>
					<p>{texts.setup.chosenFolder(setup.folderName)}</p>
					<form
						noValidate
						className={styles.form}
						onSubmit={(event: React.SubmitEvent<HTMLFormElement>) => {
							event.preventDefault();
							apply();
						}}
					>
						{isNew && !removing ? (
							<div className={styles.field}>
								<label htmlFor={nameId}>{texts.setup.nameLabel}</label>
								<input
									ref={nameRef}
									id={nameId}
									className={styles.input}
									value={name}
									required
									autoComplete="off"
									readOnly={applying}
									aria-invalid={nameMissing}
									aria-describedby={nameMissing ? nameErrorId : undefined}
									onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
										setName(event.target.value);
										setNameMissing(false);
									}}
								/>
								{nameMissing ? (
									<p id={nameErrorId} role="alert" className={styles.error}>
										{texts.setup.nameRequired}
									</p>
								) : null}
							</div>
						) : null}
						{nothing ? <p>{texts.setup.nothingToDo}</p> : null}
						{!removing && unconfigured ? (
							<p className={styles.warning}>{texts.setup.noSettings}</p>
						) : null}
						{removing ? (
							<p className={styles.warning}>{texts.setup.closeSessions}</p>
						) : null}
						{removing ? (
							<div className={styles.section}>
								<label className={styles.option}>
									<input
										type="checkbox"
										checked={!deleteHistory}
										disabled={applying}
										aria-describedby={deleteHistory ? eraseId : undefined}
										onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
											const erase: boolean = !event.target.checked;
											setDeleteHistory(erase);
											setPlanning(true);
											run(erase);
										}}
									/>
									<span>{texts.setup.keepHistory}</span>
								</label>
								{deleteHistory ? (
									<p id={eraseId} className={styles.error}>
										{texts.setup.eraseWarning}
									</p>
								) : null}
							</div>
						) : null}
						<FileList files={preview.files} />
						<Lines
							title={texts.setup.addedLines}
							kind="added"
							lines={preview.addedLines}
						/>
						<Lines
							title={texts.setup.removedLines}
							kind="removed"
							lines={preview.removedLines}
						/>
						{removing || nothing ? (
							<div className={styles.notes}>
								<p>{texts.setup.permissionNote}</p>
							</div>
						) : (
							<InstallNotes files={preview.files} />
						)}
						<div className={styles.actions}>
							<Button
								ref={confirmRef}
								type="submit"
								variant={removing ? 'danger' : 'primary'}
								disabled={applying || planning}
							>
								{confirmLabel}
							</Button>
							<Button disabled={applying} onClick={cancel}>
								{texts.setup.cancel}
							</Button>
						</div>
					</form>
				</Card>
			) : null}
		</>
	);
}

function useReleaseOnLeave(pending: PendingSetup | null, end: (ended: PendingSetup) => void): void {
	const held: React.RefObject<PendingSetup | null> = useRef<PendingSetup>(null);

	useEffect(() => {
		if (!pending) return;
		held.current = pending;
		return (): void => {
			held.current = null;
			queueMicrotask(() => {
				if (held.current === pending) return;
				pending.setup.release();
				end(pending);
			});
		};
	}, [pending, end]);
}

export function Setup(): React.JSX.Element {
	const { pending, end } = useContext(SetupContext);
	useReleaseOnLeave(pending, end);

	if (!pending) return <Navigate to="/" replace />;

	return (
		<Screen
			title={pending.mode === 'remove' ? texts.screens.monitoring : texts.screens.projects}
		>
			<div className={styles.content}>
				<SetupFlow pending={pending} />
			</div>
		</Screen>
	);
}
