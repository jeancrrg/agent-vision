import { useId } from 'react';
import { Link } from 'react-router';
import { Card } from '../../kit/card/card';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { monitoringStatuses, type ProjectStatus } from '../../project-status';
import { type ProjectView, useProject } from '../../state/use-project';
import { texts } from '../../texts';
import styles from './project-card.module.css';

interface ProjectCardProps {
	id: string;
	name: string;
	floor: number;
	badge?: string;
}

function statusOf(view: ProjectView): ProjectStatus {
	const { statuses } = texts.projects;
	switch (view.status) {
		case 'ready':
			return monitoringStatuses[view.project.monitoring.status];
		case 'setup_required':
			return view.reason === 'old_access'
				? { badge: 'noSignal', label: statuses.setupAgain }
				: { badge: 'neverCalled', label: statuses.notConfigured };
		case 'access_required':
			return { badge: 'noSignal', label: statuses.accessExpired };
		case 'folder_missing':
			return { badge: 'noSignal', label: statuses.folderMissing };
		case 'loading':
			return { badge: 'idle', label: statuses.checking };
		case 'error':
		case 'not_found':
			return { badge: 'noSignal', label: statuses.readError };
	}
}

export function ProjectCard({ id, name, floor, badge }: ProjectCardProps): React.JSX.Element {
	const view: ProjectView = useProject(id);
	const nameId: string = useId();
	const status: ProjectStatus = statusOf(view);
	const base: string = `/p/${encodeURIComponent(id)}`;
	const watchable: boolean = view.status === 'ready' || view.status === 'access_required';

	return (
		<Card aria-labelledby={nameId} className={styles.card}>
			<span className={styles.floor}>{texts.projects.floor(floor)}</span>
			<div className={styles.info}>
				<h2 id={nameId} className={styles.name}>
					{name}
				</h2>
				<p className={styles.detail}>
					<StateBadge state={status.badge} label={status.label} variant="plain" />
				</p>
			</div>
			{badge ? <span className={styles.badge}>{badge}</span> : null}
			<div className={styles.links}>
				{watchable ? (
					<Link
						to={`${base}/ao-vivo`}
						className={styles.link}
						aria-label={texts.projects.openLiveOf(name)}
					>
						{texts.projects.openLive}
					</Link>
				) : null}
				<Link
					to={`${base}/monitoramento`}
					className={styles.link}
					aria-label={texts.projects.settingsOf(name)}
				>
					{texts.projects.settings}
				</Link>
			</div>
		</Card>
	);
}
