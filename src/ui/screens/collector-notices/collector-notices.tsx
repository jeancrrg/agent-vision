import { useContext, useId, useRef, useState } from 'react';
import type { CollectorUpdateResult, OpenedProject } from '../../../application/project-catalog';
import { Button } from '../../kit/button/button';
import { Dialog } from '../../kit/dialog/dialog';
import { ProjectRefreshContext } from '../../state/project-refresh-context';
import { ProjectsContext } from '../../state/projects-context';
import { useRootPicker } from '../../state/use-root-picker';
import { texts } from '../../texts';
import { RefusalAlert } from '../refusal-alert/refusal-alert';
import { UnlistButton } from '../unlist-button/unlist-button';
import styles from './collector-notices.module.css';

type Outcome = CollectorUpdateResult['status'] | 'failed' | null;

const failures: Readonly<Record<Exclude<Outcome, 'applied' | null>, string>> = {
	access_denied: texts.monitoring.accessDenied,
	stale_app: texts.setup.stale,
	verification_failed: texts.monitoring.unverified,
	needs_root: texts.monitoring.needsRoot,
	failed: texts.projects.genericError,
};

function Notice({
	title,
	text,
	quiet = false,
	children,
}: {
	title?: string;
	text: string;
	quiet?: boolean;
	children?: React.ReactNode;
}): React.JSX.Element {
	const titleId: string = useId();

	return (
		<section
			aria-labelledby={title ? titleId : undefined}
			className={`${styles.notice} ${quiet ? styles.quiet : ''}`}
		>
			{title ? (
				<h2 id={titleId} className={styles.title}>
					{title}
				</h2>
			) : null}
			<p role={quiet ? undefined : 'alert'}>{text}</p>
			{children ? <div className={styles.actions}>{children}</div> : null}
		</section>
	);
}

export function CollectorNotices({
	project,
	showUnconfigured = false,
}: {
	project: OpenedProject;
	showUnconfigured?: boolean;
}): React.JSX.Element {
	const { catalog, demo } = useContext(ProjectsContext);
	const refresh: () => void = useContext(ProjectRefreshContext);
	const { refusal, pick } = useRootPicker();
	const [outcome, setOutcome] = useState<Outcome>(null);
	const [asking, setAsking] = useState<boolean>(false);
	const busy: React.RefObject<boolean> = useRef(false);
	const { status, collectorAlert } = project.monitoring;
	const interactive: boolean = Boolean(catalog) && !demo;
	const stale: boolean = status === 'stale_app';

	function update(): void {
		if (!catalog || busy.current) return;
		busy.current = true;
		setAsking(false);
		setOutcome(null);
		catalog
			.updateCollector(project.id)
			.then(
				(result: CollectorUpdateResult) => {
					setOutcome(result.status);
					if (result.status === 'applied' || result.status === 'stale_app') refresh();
				},
				() => setOutcome('failed'),
			)
			.finally(() => {
				busy.current = false;
			});
	}

	const configure: React.JSX.Element = (
		<Button variant="primary" onClick={() => pick(project.target, 'install')}>
			{texts.projects.configure}
		</Button>
	);

	const restore: React.JSX.Element | null =
		interactive && !stale ? (
			<>
				<Button variant="primary" onClick={update}>
					{texts.monitoring.restore}
				</Button>
				<span className={styles.hint}>{texts.monitoring.permissionHint}</span>
			</>
		) : null;

	return (
		<div className={styles.notices}>
			{stale ? (
				<Notice title={texts.setup.staleTitle} text={texts.setup.stale}>
					<Button variant="primary" onClick={() => window.location.reload()}>
						{texts.setup.reload}
					</Button>
					{interactive ? <UnlistButton id={project.id} name={project.name} /> : null}
				</Notice>
			) : null}
			{collectorAlert === 'missing_collector' ? (
				<Notice
					title={texts.monitoring.missingTitle}
					text={stale ? texts.monitoring.missingStaleText : texts.monitoring.missingText}
				>
					{restore}
				</Notice>
			) : null}
			{collectorAlert === 'collector_changed' ? (
				<Notice title={texts.monitoring.changedTitle} text={texts.monitoring.changedText}>
					<Button onClick={() => window.location.reload()}>{texts.setup.reload}</Button>
					{restore}
				</Notice>
			) : null}
			{status === 'collector_outdated' ? (
				<Notice title={texts.projects.statuses.collectorOutdated} text="" quiet>
					{interactive ? (
						<>
							<Button variant="primary" onClick={() => setAsking(true)}>
								{texts.monitoring.updateCollector}
							</Button>
							<span className={styles.hint}>{texts.monitoring.permissionHint}</span>
						</>
					) : null}
				</Notice>
			) : null}
			{status === 'hooks_outdated' ? (
				<Notice text={texts.monitoring.hooksOutdated} quiet>
					{interactive ? configure : null}
				</Notice>
			) : null}
			{status === 'not_configured' && showUnconfigured ? (
				<Notice text={texts.monitoring.notConfigured} quiet>
					{interactive ? configure : null}
				</Notice>
			) : null}
			{interactive ? (
				<p role="status" className={styles.result}>
					{outcome === 'applied' ? texts.monitoring.updated : null}
				</p>
			) : null}
			{outcome !== null && outcome !== 'applied' ? (
				<Notice text={failures[outcome]}>
					{outcome === 'needs_root' ? configure : null}
				</Notice>
			) : null}
			<RefusalAlert refusal={refusal} />
			<Dialog
				role="alertdialog"
				open={asking}
				title={texts.monitoring.updateCollector}
				onClose={() => setAsking(false)}
				actions={
					<>
						<Button onClick={() => setAsking(false)}>{texts.projects.cancel}</Button>
						<Button variant="primary" onClick={update}>
							{texts.monitoring.update}
						</Button>
					</>
				}
			>
				<p>{texts.monitoring.updateText}</p>
				<p>{texts.monitoring.permissionHint}</p>
			</Dialog>
		</div>
	);
}
