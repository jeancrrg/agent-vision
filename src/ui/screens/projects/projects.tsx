import { useContext, useId } from 'react';
import type { ProjectSummary } from '../../../application/describe-project';
import { texts } from '../../texts';
import { Card } from '../../kit/card/card';
import { DemoProjectContext } from '../../state/demo-context';
import styles from './projects.module.css';
import { EmptyScreen, Screen } from '../screen/screen';

export function Projects(): React.JSX.Element {
	const project: ProjectSummary | undefined = useContext(DemoProjectContext);
	const nameId: string = useId();

	if (!project) return <EmptyScreen title={texts.screens.projects} />;

	return (
		<Screen title={texts.screens.projects}>
			<Card aria-labelledby={nameId} className={styles.project}>
				<p className={styles.label}>{texts.demo.label}</p>
				<h2 id={nameId}>{project.name}</h2>
				<p>{texts.demo.agentsFound(project.agentCount)}</p>
				<p className={styles.muted}>{texts.demo.notice}</p>
			</Card>
		</Screen>
	);
}
