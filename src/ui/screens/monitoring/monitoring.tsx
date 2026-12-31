import { useContext, useId } from 'react';
import { useOutletContext } from 'react-router';
import type { OpenedProject } from '../../../application/project-catalog';
import { Button } from '../../kit/button/button';
import { Card } from '../../kit/card/card';
import { StateBadge } from '../../kit/state-badge/state-badge';
import { monitoringStatuses, type ProjectStatus } from '../../project-status';
import { ProjectsContext } from '../../state/projects-context';
import { useRootPicker } from '../../state/use-root-picker';
import { texts } from '../../texts';
import { CollectorNotices } from '../collector-notices/collector-notices';
import { RefusalAlert } from '../refusal-alert/refusal-alert';
import { Screen } from '../screen/screen';
import { UnlistButton } from '../unlist-button/unlist-button';
import styles from './monitoring.module.css';

function Situation({ project }: { project: OpenedProject }): React.JSX.Element {
	const { catalog, demo } = useContext(ProjectsContext);
	const { refusal, pick } = useRootPicker();
	const titleId: string = useId();
	const { status } = project.monitoring;
	const { badge, label }: ProjectStatus = monitoringStatuses[status];
	const unconfigured: boolean = status === 'not_configured';

	return (
		<Card aria-labelledby={titleId} className={styles.card}>
			<h2 id={titleId}>{texts.monitoring.stateTitle}</h2>
			<StateBadge state={badge} label={label} />
			<p className={styles.muted}>{texts.monitoring.rootNote}</p>
			<CollectorNotices project={project} />
			<RefusalAlert refusal={refusal} />
			{catalog && !demo ? (
				<div className={styles.actions}>
					{status === 'configured' ? (
						<Button variant="primary" onClick={() => pick(project.target, 'install')}>
							{texts.projects.configureAgain}
						</Button>
					) : null}
					{unconfigured ? (
						<>
							<Button
								variant="primary"
								onClick={() => pick(project.target, 'install')}
							>
								{texts.projects.configure}
							</Button>
							<UnlistButton id={project.id} name={project.name} />
						</>
					) : status !== 'stale_app' ? (
						<Button variant="danger" onClick={() => pick(project.target, 'remove')}>
							{texts.setup.remove}
						</Button>
					) : null}
				</div>
			) : null}
		</Card>
	);
}

export function Monitoring(): React.JSX.Element {
	const project: OpenedProject = useOutletContext<OpenedProject>();
	const { demo } = useContext(ProjectsContext);

	return (
		<Screen title={texts.screens.monitoring}>
			<div className={styles.content}>
				<p>{texts.monitoring.project(project.name)}</p>
				{demo ? <p className={styles.demo}>{texts.monitoring.demoNotice}</p> : null}
				<Situation key={project.id} project={project} />
			</div>
		</Screen>
	);
}
