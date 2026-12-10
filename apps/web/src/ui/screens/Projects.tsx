import { useContext, useId } from 'react';
import { texts } from '../i18n';
import { Card } from '../kit/Card';
import { DemoProjectContext } from '../state/demo-context';
import styles from './Screen.module.css';
import { EmptyScreen, Screen } from './Screen';

export function Projects() {
  const project = useContext(DemoProjectContext);
  const nameId = useId();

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
