import { COLLECTOR_VERSION } from '../contract/version';
import type { ProjectFolder } from '../ports/project-folder';
import { compareVersions, readCollectorVersion } from './install/collector-version';
import { encode, hasSameBytes } from './install/folder-state';
import { HOOKS_VERSION } from './install/hooks';

export type MonitoringStatus =
	| 'configured'
	| 'hooks_outdated'
	| 'collector_outdated'
	| 'missing_collector'
	| 'collector_changed'
	| 'not_configured'
	| 'stale_app';

export type CollectorAlert = 'missing_collector' | 'collector_changed';

export interface Monitoring {
	status: MonitoringStatus;
	collectorAlert: CollectorAlert | null;
}

export interface RecordedCollector {
	version: string;
	content: string;
}

export interface RecordedVersions {
	hooksVersion: number | null;
	collector: RecordedCollector | null;
}

export const COLLECTOR_FILE: string = 'collector.mjs';

export function embeddedCollector(content: string): RecordedCollector {
	return { version: readCollectorVersion(content) ?? COLLECTOR_VERSION, content };
}

export function isNewerThanPage(record: RecordedVersions, page: RecordedCollector): boolean {
	return (
		(record.hooksVersion ?? 0) > HOOKS_VERSION ||
		(record.collector !== null && compareVersions(record.collector.version, page.version) > 0)
	);
}

export async function inspectMonitoring(
	folder: ProjectFolder,
	record: RecordedVersions,
	page: RecordedCollector,
): Promise<Monitoring & { isRecordBehind: boolean }> {
	const bytes: Uint8Array | null = await folder.readBytes(COLLECTOR_FILE, 0);
	const holds = (text: string): boolean => hasSameBytes(bytes, encode(text));
	const isCurrent: boolean = holds(page.content);
	const isRecorded: boolean = record.collector !== null && holds(record.collector.content);
	const collectorAlert: CollectorAlert | null =
		bytes === null ? 'missing_collector' : isCurrent || isRecorded ? null : 'collector_changed';

	if (isNewerThanPage(record, page)) {
		return { status: 'stale_app', collectorAlert, isRecordBehind: false };
	}
	const hasOldHooks: boolean = (record.hooksVersion ?? 0) < HOOKS_VERSION;
	const fileStatus: MonitoringStatus = !isCurrent
		? 'collector_outdated'
		: hasOldHooks
			? 'hooks_outdated'
			: 'configured';
	return {
		status: collectorAlert ?? fileStatus,
		collectorAlert,
		isRecordBehind: isCurrent && record.collector?.content !== page.content,
	};
}
