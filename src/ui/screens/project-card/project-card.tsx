import { useId } from 'react';
import { Link } from 'react-router';
import { Card } from '../../kit/card/card';
import { type ProjectView, useProject } from '../../state/use-project';
import { texts } from '../../texts';
import styles from './project-card.module.css';

interface ProjectCardProps {
	id: string;
	name: string;
	floor: number;
	badge?: string;
}

function detailOf(view: ProjectView): string {
	if (view.status === 'ready') return texts.projects.agentCount(view.project.agentCount);
	if (view.status === 'access_required') return texts.projects.accessExpired;
	if (view.status === 'folder_missing') return texts.projects.missingFolder;
	if (view.status === 'loading') return texts.projects.checkingFolder;
	return texts.projects.unreadableFolder;
}

export function ProjectCard({ id, name, floor, badge }: ProjectCardProps): React.JSX.Element {
	const view: ProjectView = useProject(id);
	const nameId: string = useId();
	const detailId: string = useId();

	return (
		<Card aria-labelledby={nameId} className={styles.card}>
			<span className={styles.floor}>{texts.projects.floor(floor)}</span>
			<div className={styles.info}>
				<h2 id={nameId} className={styles.name}>
					{name}
				</h2>
				<p id={detailId} className={styles.detail}>
					{detailOf(view)}
				</p>
			</div>
			{badge ? <span className={styles.badge}>{badge}</span> : null}
			<Link
				to={`/p/${encodeURIComponent(id)}/monitoramento`}
				className={styles.link}
				aria-describedby={`${nameId} ${detailId}`}
			>
				<span className={styles.linkLabel}>{texts.monitoring.openMonitoring}</span>
			</Link>
		</Card>
	);
}
