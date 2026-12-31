import { describe, expect, it } from 'vitest';
import { createMemoryProjectFolder } from '../adapters/fs-memory/memory-project-folder';
import type { ProjectFolder } from '../ports/project-folder';
import { HOOKS_VERSION } from './install/hooks';
import {
	embeddedCollector,
	inspectMonitoring,
	type CollectorAlert,
	type MonitoringStatus,
	type RecordedCollector,
	type RecordedVersions,
} from './monitoring';

const PAGE: RecordedCollector = embeddedCollector('// agent-vision collector 1.1.0\n');
const OLD: RecordedCollector = embeddedCollector('// agent-vision collector 1.0.0\n');
const NEW: RecordedCollector = embeddedCollector('// agent-vision collector 2.0.0\n');

function folderWith(content: string | null): ProjectFolder {
	return createMemoryProjectFolder(
		'agent-vision',
		content === null ? {} : { 'collector.mjs': content },
	);
}

describe('inspectMonitoring', () => {
	it.each<
		[string, string | null, RecordedVersions, MonitoringStatus, CollectorAlert | null, boolean]
	>([
		[
			'everything is current',
			PAGE.content,
			{ hooksVersion: HOOKS_VERSION, collector: PAGE },
			'configured',
			null,
			false,
		],
		[
			'the file is current and the record is behind',
			PAGE.content,
			{ hooksVersion: HOOKS_VERSION, collector: OLD },
			'configured',
			null,
			true,
		],
		[
			'the recorded collector is older than the page',
			OLD.content,
			{ hooksVersion: HOOKS_VERSION, collector: OLD },
			'collector_outdated',
			null,
			false,
		],
		[
			'the hooks are older than the page',
			PAGE.content,
			{ hooksVersion: HOOKS_VERSION - 1, collector: PAGE },
			'hooks_outdated',
			null,
			false,
		],
		[
			'the collector was changed',
			'alterado',
			{ hooksVersion: HOOKS_VERSION, collector: PAGE },
			'collector_changed',
			'collector_changed',
			false,
		],
		[
			'the collector is missing',
			null,
			{ hooksVersion: HOOKS_VERSION, collector: PAGE },
			'missing_collector',
			'missing_collector',
			false,
		],
		[
			'the setup has a newer collector',
			NEW.content,
			{ hooksVersion: HOOKS_VERSION, collector: NEW },
			'stale_app',
			null,
			false,
		],
		[
			'the setup has newer hooks and the collector is missing',
			null,
			{ hooksVersion: HOOKS_VERSION + 1, collector: PAGE },
			'stale_app',
			'missing_collector',
			false,
		],
	])(
		'should report the situation when %s',
		async (
			_name: string,
			content: string | null,
			record: RecordedVersions,
			status: MonitoringStatus,
			collectorAlert: CollectorAlert | null,
			isRecordBehind: boolean,
		) => {
			await expect(inspectMonitoring(folderWith(content), record, PAGE)).resolves.toEqual({
				status,
				collectorAlert,
				isRecordBehind,
			});
		},
	);
});
