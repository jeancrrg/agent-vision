import { useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import type { ListedProject, ProjectCatalog } from '../../../application/project-catalog';
import building from '../../assets/office-building.svg';
import { Button } from '../../kit/button/button';
import { FolderIcon } from '../../kit/icons/icons';
import { ProjectsContext } from '../../state/projects-context';
import { useDocumentTitle } from '../../state/use-document-title';
import { useRootPicker } from '../../state/use-root-picker';
import { texts } from '../../texts';
import { ProjectCard } from '../project-card/project-card';
import { RefusalAlert } from '../refusal-alert/refusal-alert';
import styles from './projects.module.css';

type List =
	{ status: 'loading' } | { status: 'error' } | { status: 'ready'; entries: ListedProject[] };

function noticeOf(state: unknown): string {
	return typeof state === 'object' &&
		state !== null &&
		'notice' in state &&
		typeof state.notice === 'string'
		? state.notice
		: '';
}

function ProjectLibrary({ catalog }: { catalog: ProjectCatalog }): React.JSX.Element {
	const [list, setList] = useState<List>({ status: 'loading' });
	const { refusal, pick } = useRootPicker();

	useEffect(() => {
		let active: boolean = true;
		catalog.list().then(
			(entries: ListedProject[]) => {
				if (active) setList({ status: 'ready', entries });
			},
			() => {
				if (active) setList({ status: 'error' });
			},
		);
		return () => {
			active = false;
		};
	}, [catalog]);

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
						.map(({ id, name }: ListedProject, index: number) => (
							<li key={id}>
								<ProjectCard id={id} name={name} floor={index + 1} />
							</li>
						))
						.reverse()}
				</ul>
			) : null}
			{list.status === 'error' ? (
				<p role="alert" className={styles.alert}>
					{texts.projects.loadError}
				</p>
			) : null}
			<RefusalAlert refusal={refusal} />
			<div className={styles.open}>
				<Button variant="primary" size="lg" onClick={() => pick(null, 'install')}>
					<FolderIcon />
					{texts.projects.add}
				</Button>
				<span className={styles.hint}>{texts.projects.addHint}</span>
			</div>
		</>
	);
}

export function Projects(): React.JSX.Element {
	const { catalog, demo } = useContext(ProjectsContext);
	const notice: string = noticeOf(useLocation().state);
	const [announcement, setAnnouncement] = useState<string>('');
	useDocumentTitle(texts.screens.projects);

	// The live region has to be on screen before its text arrives, or it is not announced.
	useEffect(() => {
		const timer: number = window.setTimeout(() => setAnnouncement(notice), 0);
		return (): void => window.clearTimeout(timer);
	}, [notice]);

	return (
		<div className={styles.office}>
			<div className={styles.stage}>
				<img src={building} alt={texts.projects.building} className={styles.building} />
			</div>
			<div className={styles.column}>
				<h1>{texts.projects.title}</h1>
				<p className={styles.subtitle}>{texts.projects.subtitle}</p>
				<p role="status" className={styles.status}>
					{announcement}
				</p>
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
