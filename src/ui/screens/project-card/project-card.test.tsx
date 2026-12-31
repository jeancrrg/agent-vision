import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { MonitoringStatus, OpenResult } from '../../../application/project-catalog';
import { ProjectsContext, type ProjectsValue } from '../../state/projects-context';
import {
	fakeCatalog,
	openedProject,
	readyResult,
	targetOf,
	type FakeCatalog,
} from '../../test-support';
import { texts } from '../../texts';
import { ProjectCard } from './project-card';

const { statuses } = texts.projects;

function show(value: ProjectsValue, badge?: string): HTMLElement {
	render(
		<MemoryRouter>
			<ProjectsContext value={value}>
				<ProjectCard id="a/b" name="loja" floor={3} badge={badge} />
			</ProjectsContext>
		</MemoryRouter>,
	);
	return screen.getByRole('article', { name: 'loja' });
}

const settings = (): HTMLElement =>
	screen.getByRole('link', { name: texts.projects.settingsOf('loja') });
const live = (): HTMLElement | null =>
	screen.queryByRole('link', { name: texts.projects.openLiveOf('loja') });

describe('ProjectCard', () => {
	it('should display the floor, the name and that the folder is being checked', () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.open.mockReturnValue(new Promise<OpenResult>(() => undefined));

		const card: HTMLElement = show({ catalog });

		expect(card).toHaveTextContent('3º');
		expect(card).toHaveTextContent(statuses.checking);
		expect(live()).not.toBeInTheDocument();
		expect(settings()).toHaveAttribute('href', '/p/a%2Fb/monitoramento');
	});

	it.each<[MonitoringStatus, string]>([
		['configured', statuses.configured],
		['hooks_outdated', statuses.collectorOutdated],
		['collector_outdated', statuses.collectorOutdated],
		['collector_changed', statuses.collectorChanged],
		['missing_collector', statuses.collectorMissing],
		['not_configured', statuses.notConfigured],
		['stale_app', statuses.reload],
	])(
		'should display the situation and both links when monitoring is %s',
		async (status: MonitoringStatus, text: string) => {
			show({ catalog: fakeCatalog(readyResult({ status })) });

			expect(await screen.findByText(text)).toBeVisible();
			expect(live()).toHaveAttribute('href', '/p/a%2Fb/ao-vivo');
		},
	);

	it.each<[string, OpenResult, boolean]>([
		[
			statuses.accessExpired,
			{
				status: 'access_required',
				reauthorization: {
					id: 'a/b',
					name: 'loja',
					confirm: () => Promise.resolve(false),
				},
			},
			true,
		],
		[
			statuses.folderMissing,
			{ status: 'folder_missing', name: 'loja', target: targetOf() },
			false,
		],
		[
			statuses.notConfigured,
			{
				status: 'setup_required',
				reason: 'not_configured',
				name: 'loja',
				target: targetOf(),
			},
			false,
		],
		[
			statuses.setupAgain,
			{ status: 'setup_required', reason: 'old_access', name: 'loja', target: targetOf() },
			false,
		],
		[statuses.readError, { status: 'not_found' }, false],
	])(
		'should display "%s" when the project is not ready',
		async (text: string, result: OpenResult, watchable: boolean) => {
			show({ catalog: fakeCatalog(result) });

			expect(await screen.findByText(text)).toBeVisible();
			expect(live() !== null).toBe(watchable);
			expect(settings()).toBeVisible();
		},
	);

	it('should display that the folder cannot be read when opening fails', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.open.mockRejectedValue(new Error('falha'));

		show({ catalog });

		expect(await screen.findByText(statuses.readError)).toBeVisible();
		expect(screen.queryByText('falha')).not.toBeInTheDocument();
		expect(catalog.open).toHaveBeenCalledWith('a/b');
	});

	it('should use the demo project without opening the catalog', () => {
		const catalog: FakeCatalog = fakeCatalog();

		const card: HTMLElement = show(
			{ catalog, demo: openedProject({}, { id: 'a/b' }) },
			texts.demo.label,
		);

		expect(card).toHaveTextContent(statuses.configured);
		expect(card).toHaveTextContent(texts.demo.label);
		expect(catalog.open).not.toHaveBeenCalled();
	});
});
