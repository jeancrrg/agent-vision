import { useContext, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type {
	AddResult,
	PickResult,
	ProjectCatalog,
	ProjectEntry,
	ProjectReauthorization,
	ProjectSelection,
} from '../../../application/project-catalog';
import { texts } from '../../texts';
import { Button } from '../../kit/button/button';
import { Dialog } from '../../kit/dialog/dialog';
import { FolderIcon } from '../../kit/icons/icons';
import building from '../../assets/office-building.svg';
import { ProjectsContext } from '../../state/projects-context';
import styles from './projects.module.css';
import { ProjectCard } from '../project-card/project-card';

type List =
	{ status: 'loading' } | { status: 'error' } | { status: 'ready'; entries: ProjectEntry[] };
type Step =
	| { status: 'idle' }
	| { status: 'picking' }
	| { status: 'naming' | 'saving'; selection: ProjectSelection }
	| { status: 'confirming' | 'authorizing'; reauthorization: ProjectReauthorization };
type Notice =
	| { kind: 'wrong_folder'; folderName: string }
	| { kind: 'global_folder' }
	| { kind: 'no_agents'; name: string }
	| { kind: 'error' }
	| null;

const monitoringPath = (id: string): string => `/p/${encodeURIComponent(id)}/monitoramento`;

interface NameDialogProps {
	open: boolean;
	saving: boolean;
	onSubmit: (name: string) => void;
	onCancel: () => void;
}

function NameDialog({ open, saving, onSubmit, onCancel }: NameDialogProps): React.JSX.Element {
	const [name, setName] = useState<string>('');
	const inputRef: React.RefObject<HTMLInputElement | null> = useRef<HTMLInputElement>(null);
	const formId: string = useId();
	const inputId: string = useId();

	useEffect(() => {
		if (open) inputRef.current?.focus();
	}, [open]);

	return (
		<Dialog
			open={open}
			title={texts.projects.add}
			onClose={() => {
				if (!saving) onCancel();
			}}
			actions={
				<>
					<Button disabled={saving} onClick={onCancel}>
						{texts.projects.cancel}
					</Button>
					<Button type="submit" form={formId} variant="primary" disabled={saving}>
						{texts.projects.confirm}
					</Button>
				</>
			}
		>
			<form
				id={formId}
				className={styles.form}
				onSubmit={(event: React.SubmitEvent<HTMLFormElement>) => {
					event.preventDefault();
					onSubmit(name.trim());
				}}
			>
				<label htmlFor={inputId}>{texts.projects.nameLabel}</label>
				<input
					ref={inputRef}
					id={inputId}
					className={styles.input}
					value={name}
					required
					pattern=".*\S.*"
					autoComplete="off"
					readOnly={saving}
					onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
						setName(event.target.value)
					}
				/>
			</form>
		</Dialog>
	);
}

interface AccessDialogProps {
	name: string | null;
	busy: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

function AccessDialog({ name, busy, onConfirm, onCancel }: AccessDialogProps): React.JSX.Element {
	const confirmRef: React.RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const open: boolean = name !== null;

	useEffect(() => {
		if (open) confirmRef.current?.focus();
	}, [open]);

	return (
		<Dialog
			role="alertdialog"
			open={open}
			title={texts.projects.accessTitle}
			onClose={() => {
				if (!busy) onCancel();
			}}
			actions={
				<>
					<Button disabled={busy} onClick={onCancel}>
						{texts.projects.cancel}
					</Button>
					<Button ref={confirmRef} variant="primary" disabled={busy} onClick={onConfirm}>
						{texts.projects.allowAccess}
					</Button>
				</>
			}
		>
			{name === null ? null : <p>{texts.projects.accessQuestion(name)}</p>}
		</Dialog>
	);
}

function ProjectLibrary({ catalog }: { catalog: ProjectCatalog }): React.JSX.Element {
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const [list, setList] = useState<List>({ status: 'loading' });
	const [step, setStep] = useState<Step>({ status: 'idle' });
	const [notice, setNotice] = useState<Notice>(null);
	const [saved, setSaved] = useState<number>(0);
	const [selections, setSelections] = useState<number>(0);

	useEffect(() => {
		let active: boolean = true;
		catalog.list().then(
			(entries: ProjectEntry[]) => {
				if (active) setList({ status: 'ready', entries });
			},
			() => {
				if (active) setList({ status: 'error' });
			},
		);
		return () => {
			active = false;
		};
	}, [catalog, saved]);

	async function pick(): Promise<void> {
		if (step.status !== 'idle') return;
		setStep({ status: 'picking' });
		setNotice(null);
		try {
			const result: PickResult = await catalog.pick();
			if (result.status === 'selected') {
				setSelections((count: number) => count + 1);
				setStep({ status: 'naming', selection: result.selection });
				return;
			}
			if (result.status === 'access_required') {
				setStep({ status: 'confirming', reauthorization: result.reauthorization });
				return;
			}
			if (result.status === 'existing') await navigate(monitoringPath(result.id));
			if (result.status === 'wrong_folder') {
				setNotice({ kind: 'wrong_folder', folderName: result.folderName });
			}
			if (result.status === 'global_folder') setNotice({ kind: 'global_folder' });
		} catch {
			setNotice({ kind: 'error' });
		}
		setStep({ status: 'idle' });
	}

	async function save(selection: ProjectSelection, name: string): Promise<void> {
		setStep({ status: 'saving', selection });
		try {
			const result: AddResult = await selection.add(name);
			if (result.status === 'added') {
				setSaved((count: number) => count + 1);
				if (result.agentCount === 0) setNotice({ kind: 'no_agents', name });
			}
		} catch {
			setNotice({ kind: 'error' });
		}
		setStep({ status: 'idle' });
	}

	async function authorize(reauthorization: ProjectReauthorization): Promise<void> {
		setStep({ status: 'authorizing', reauthorization });
		try {
			if (await reauthorization.confirm()) {
				await navigate(monitoringPath(reauthorization.id));
				return;
			}
		} catch {
			setNotice({ kind: 'error' });
		}
		setStep({ status: 'idle' });
	}

	return (
		<>
			{list.status === 'loading' ? (
				<p className={styles.muted}>{texts.projects.loading}</p>
			) : null}
			{list.status === 'ready' && list.entries.length === 0 ? (
				<p className={styles.muted}>{texts.projects.empty}</p>
			) : null}
			{list.status === 'ready' && list.entries.length > 0 ? (
				<ul aria-label={texts.projects.list} className={styles.list}>
					{list.entries
						.map(({ id, name }: ProjectEntry, index: number) => (
							<li key={id}>
								<ProjectCard id={id} name={name} floor={index + 1} />
							</li>
						))
						.reverse()}
				</ul>
			) : null}
			<p role="status" className={styles.status}>
				{notice?.kind === 'no_agents' ? texts.projects.noAgents(notice.name) : null}
			</p>
			{notice?.kind === 'wrong_folder' ? (
				<p role="alert" className={styles.alert}>
					{texts.projects.wrongFolder(notice.folderName)}
				</p>
			) : null}
			{notice?.kind === 'global_folder' ? (
				<p role="alert" className={styles.alert}>
					{texts.projects.globalFolder}
				</p>
			) : null}
			{notice?.kind === 'error' || list.status === 'error' ? (
				<p role="alert" className={styles.alert}>
					{texts.projects.genericError}
				</p>
			) : null}
			<div className={styles.open}>
				<Button variant="primary" size="lg" onClick={() => void pick()}>
					<FolderIcon />
					{texts.projects.openOffice}
				</Button>
				<span className={styles.hint}>{texts.projects.openHint}</span>
			</div>
			<NameDialog
				key={selections}
				open={step.status === 'naming' || step.status === 'saving'}
				saving={step.status === 'saving'}
				onSubmit={(name: string) => {
					if (step.status === 'naming') void save(step.selection, name);
				}}
				onCancel={() => setStep({ status: 'idle' })}
			/>
			<AccessDialog
				name={
					step.status === 'confirming' || step.status === 'authorizing'
						? step.reauthorization.name
						: null
				}
				busy={step.status === 'authorizing'}
				onConfirm={() => {
					if (step.status === 'confirming') void authorize(step.reauthorization);
				}}
				onCancel={() => setStep({ status: 'idle' })}
			/>
		</>
	);
}

export function Projects(): React.JSX.Element {
	const { catalog, demo } = useContext(ProjectsContext);

	useEffect(() => {
		document.title = texts.app.title(texts.screens.projects);
	}, []);

	return (
		<div className={styles.office}>
			<div className={styles.stage}>
				<img src={building} alt={texts.projects.building} className={styles.building} />
			</div>
			<div className={styles.column}>
				<h1>{texts.projects.title}</h1>
				<p className={styles.subtitle}>{texts.projects.subtitle}</p>
				{demo ? (
					<>
						<ul aria-label={texts.projects.list} className={styles.list}>
							<li>
								<ProjectCard
									id={demo.id}
									name={demo.name}
									floor={1}
									badge={texts.demo.label}
								/>
							</li>
						</ul>
						<p className={styles.hint}>{texts.demo.notice}</p>
					</>
				) : null}
				{!demo && catalog ? <ProjectLibrary catalog={catalog} /> : null}
			</div>
		</div>
	);
}
