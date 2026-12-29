import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useMatches, useNavigate, useParams } from 'react-router';
import {
	FolderMissingError,
	type ProjectCatalog,
	type ProjectReauthorization,
	type RelinkResult,
} from '../../../application/project-catalog';
import robotHead from '../../assets/robot-head.svg';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { Dialog } from '../../kit/dialog/dialog';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { ProjectsContext } from '../../state/projects-context';
import { type ProjectView, useProject } from '../../state/use-project';
import { texts } from '../../texts';
import { Screen } from '../screen/screen';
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
		<StatePanel badge={texts.projects.expiredBadge} title={texts.projects.expiredTitle}>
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

type Step =
	| { status: 'idle' }
	| { status: 'picking' }
	| { status: 'confirming' | 'authorizing'; reauthorization: ProjectReauthorization }
	| { status: 'removing' | 'deleting' };

type Notice = string | null;

function noticeOf(result: Exclude<RelinkResult, { status: 'selected' }>): Notice {
	switch (result.status) {
		case 'wrong_folder':
			return texts.projects.wrongFolder(result.folderName);
		case 'global_folder':
			return texts.projects.globalFolder;
		case 'other_project':
			return texts.projects.otherProject(result.name);
		case 'cancelled':
			return null;
	}
}

interface MissingPanelProps {
	id: string;
	name: string;
	catalog: ProjectCatalog;
	onRestored: () => void;
}

function MissingPanel({ id, name, catalog, onRestored }: MissingPanelProps): React.JSX.Element {
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const [step, setStep] = useState<Step>({ status: 'idle' });
	const [notice, setNotice] = useState<Notice>(null);
	const allowRef: React.RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const keepRef: React.RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const relinking: boolean = step.status === 'confirming' || step.status === 'authorizing';
	const removing: boolean = step.status === 'removing' || step.status === 'deleting';

	useEffect(() => {
		if (relinking) allowRef.current?.focus();
	}, [relinking]);

	useEffect(() => {
		if (removing) keepRef.current?.focus();
	}, [removing]);

	const close = (): void => setStep({ status: 'idle' });

	function fail(): void {
		setNotice(texts.projects.genericError);
		close();
	}

	async function chooseAgain(): Promise<void> {
		if (step.status !== 'idle') return;
		setStep({ status: 'picking' });
		setNotice(null);
		try {
			const result: RelinkResult = await catalog.relink(id);
			if (result.status === 'selected') {
				setStep({ status: 'confirming', reauthorization: result.reauthorization });
				return;
			}
			setNotice(noticeOf(result));
			close();
		} catch {
			fail();
		}
	}

	async function allow(reauthorization: ProjectReauthorization): Promise<void> {
		setStep({ status: 'authorizing', reauthorization });
		try {
			if (await reauthorization.confirm()) onRestored();
			else close();
		} catch {
			fail();
		}
	}

	async function remove(): Promise<void> {
		setStep({ status: 'deleting' });
		try {
			await catalog.remove(id);
			await navigate('/');
		} catch {
			fail();
		}
	}

	return (
		<>
			<StatePanel badge={texts.projects.missingBadge} title={texts.projects.missingTitle}>
				<p role="alert" className={styles.text}>
					{texts.projects.missingText(name)}
				</p>
				{notice === null ? null : (
					<p role="alert" className={styles.alert}>
						{notice}
					</p>
				)}
				<div className={styles.actions}>
					<Button variant="primary" onClick={() => void chooseAgain()}>
						{texts.projects.chooseAgain}
					</Button>
					<Button
						onClick={() => {
							if (step.status !== 'idle') return;
							setNotice(null);
							setStep({ status: 'removing' });
						}}
					>
						{texts.projects.remove}
					</Button>
				</div>
			</StatePanel>
			<Dialog
				role="alertdialog"
				open={relinking}
				title={texts.projects.relinkTitle}
				onClose={() => {
					if (step.status === 'confirming') close();
				}}
				actions={
					<>
						<Button disabled={step.status === 'authorizing'} onClick={close}>
							{texts.projects.cancel}
						</Button>
						<Button
							ref={allowRef}
							variant="primary"
							disabled={step.status === 'authorizing'}
							onClick={() => {
								if (step.status === 'confirming') void allow(step.reauthorization);
							}}
						>
							{texts.projects.allowAccess}
						</Button>
					</>
				}
			>
				<p>{texts.projects.relinkQuestion(name)}</p>
			</Dialog>
			<Dialog
				role="alertdialog"
				open={removing}
				title={texts.projects.remove}
				onClose={() => {
					if (step.status === 'removing') close();
				}}
				actions={
					<>
						<Button ref={keepRef} disabled={step.status === 'deleting'} onClick={close}>
							{texts.projects.cancel}
						</Button>
						<Button
							variant="primary"
							disabled={step.status === 'deleting'}
							onClick={() => void remove()}
						>
							{texts.projects.confirmRemove}
						</Button>
					</>
				}
			>
				<p>{texts.projects.removeQuestion(name)}</p>
			</Dialog>
		</>
	);
}

type BlockedView = Exclude<ProjectView, { status: 'ready' }>;

interface BlockedPanelProps {
	id: string;
	view: BlockedView;
	catalog: ProjectCatalog | undefined;
	onRetry: () => void;
}

function BlockedPanel({ id, view, catalog, onRetry }: BlockedPanelProps): React.JSX.Element | null {
	switch (view.status) {
		case 'loading':
			return <LoadingPanel />;
		case 'error':
			return (
				<StatePanel badge={texts.projects.errorBadge} title={texts.projects.errorTitle}>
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
			return catalog ? (
				<MissingPanel id={id} name={view.name} catalog={catalog} onRestored={onRetry} />
			) : null;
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

function Gate({ id }: { id: string }): React.JSX.Element {
	const { catalog } = useContext(ProjectsContext);
	const [attempt, setAttempt] = useState<number>(0);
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

	return (
		<div ref={container} tabIndex={-1}>
			{view.status === 'ready' ? (
				<Outlet context={view.project} />
			) : (
				<Screen title={title}>
					<BlockedPanel
						id={id}
						view={view}
						catalog={catalog}
						onRetry={() => setAttempt((count: number) => count + 1)}
					/>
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
