import type { Monitoring } from '../application/project-catalog';
import type { BadgeState } from './kit/state-badge/state-badge';
import { texts } from './texts';

export interface ProjectStatus {
	badge: BadgeState;
	label: string;
}

const { statuses } = texts.projects;

export const monitoringStatuses: Readonly<Record<Monitoring['status'], ProjectStatus>> = {
	configured: { badge: 'done', label: statuses.configured },
	hooks_outdated: { badge: 'noSignal', label: statuses.collectorOutdated },
	collector_outdated: { badge: 'noSignal', label: statuses.collectorOutdated },
	collector_changed: { badge: 'noSignal', label: statuses.collectorChanged },
	missing_collector: { badge: 'noSignal', label: statuses.collectorMissing },
	not_configured: { badge: 'neverCalled', label: statuses.notConfigured },
	stale_app: { badge: 'noSignal', label: statuses.reload },
};
