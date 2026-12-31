import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi, type Mock } from 'vitest';
import type { CollectorUpdateResult, Monitoring } from '../../../application/project-catalog';
import { ProjectRefreshContext } from '../../state/project-refresh-context';
import { ProjectsContext } from '../../state/projects-context';
import {
	click,
	fakeCatalog,
	openedProject,
	stubDialog,
	type FakeCatalog,
} from '../../test-support';
import { texts } from '../../texts';
import { CollectorNotices } from './collector-notices';

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const noButton = (name: string): void => {
	expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
};

interface Shown {
	catalog: FakeCatalog;
	refresh: Mock<() => void>;
}

function show(monitoring: Partial<Monitoring>, showUnconfigured: boolean = false): Shown {
	const catalog: FakeCatalog = fakeCatalog();
	const refresh: Mock<() => void> = vi.fn<() => void>();
	render(
		<MemoryRouter>
			<ProjectsContext value={{ catalog }}>
				<ProjectRefreshContext value={refresh}>
					<CollectorNotices
						project={openedProject(monitoring)}
						showUnconfigured={showUnconfigured}
					/>
				</ProjectRefreshContext>
			</ProjectsContext>
		</MemoryRouter>,
	);
	return { catalog, refresh };
}

beforeAll(stubDialog);

describe('CollectorNotices', () => {
	it('should show nothing to act on when the project is configured', () => {
		show({ status: 'configured' });

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('should warn that the collector is missing and offer to restore it', async () => {
		const { catalog, refresh }: Shown = show({
			status: 'missing_collector',
			collectorAlert: 'missing_collector',
		});
		expect(screen.getByRole('alert')).toHaveTextContent(texts.monitoring.missingText);

		await click(button(texts.monitoring.restore));

		expect(catalog.updateCollector).toHaveBeenCalledExactlyOnceWith('p1');
		expect(catalog.pickRoot).not.toHaveBeenCalled();
		expect(refresh).toHaveBeenCalled();
		expect(screen.getByRole('status')).toHaveTextContent(texts.monitoring.updated);
	});

	it('should ask to reload before restoring when the page is old and the collector is missing', () => {
		show({ status: 'stale_app', collectorAlert: 'missing_collector' });

		expect(
			screen.getByText(
				'O arquivo collector.mjs não está em agent-vision/. Novas sessões não são registradas. Recarregue a página para poder restaurar.',
			),
		).toBeVisible();
		expect(screen.queryByText(texts.monitoring.missingText)).not.toBeInTheDocument();
		noButton(texts.monitoring.restore);
		expect(button(texts.setup.reload)).toBeVisible();
	});

	it('should alert that the collector was changed and offer to restore it', () => {
		show({ status: 'collector_changed', collectorAlert: 'collector_changed' });

		expect(screen.getByRole('alert')).toHaveTextContent(texts.monitoring.changedText);
		expect(button(texts.monitoring.restore)).toBeVisible();
		expect(button(texts.setup.reload)).toBeVisible();
	});

	it('should update the collector after confirmation without asking for the root', async () => {
		const { catalog }: Shown = show({ status: 'collector_outdated' });
		await click(button(texts.monitoring.updateCollector));
		expect(screen.getByRole('alertdialog')).toHaveTextContent(texts.monitoring.updateText);
		expect(catalog.updateCollector).not.toHaveBeenCalled();

		await click(button(texts.monitoring.update));

		expect(catalog.updateCollector).toHaveBeenCalledExactlyOnceWith('p1');
		expect(catalog.pickRoot).not.toHaveBeenCalled();
	});

	it('should ask for the root when the hooks changed', async () => {
		const { catalog }: Shown = show({ status: 'hooks_outdated' });

		await click(button(texts.projects.configure));

		expect(catalog.pickRoot).toHaveBeenCalledOnce();
		expect(catalog.updateCollector).not.toHaveBeenCalled();
	});

	it.each([
		[true, 1],
		[false, 0],
	])(
		'should warn about the missing setup only when asked to (%s)',
		(showUnconfigured: boolean, count: number) => {
			show({ status: 'not_configured' }, showUnconfigured);

			expect(screen.queryAllByText(texts.monitoring.notConfigured)).toHaveLength(count);
		},
	);

	it.each<[CollectorUpdateResult['status'], string]>([
		['access_denied', texts.monitoring.accessDenied],
		['stale_app', texts.setup.stale],
		['verification_failed', texts.monitoring.unverified],
		['needs_root', texts.monitoring.needsRoot],
	])(
		'should explain the failure when restoring ends in %s',
		async (status: CollectorUpdateResult['status'], text: string) => {
			const { catalog }: Shown = show({ collectorAlert: 'missing_collector' });
			catalog.updateCollector.mockResolvedValue({ status });

			await click(button(texts.monitoring.restore));

			expect(screen.getByText(text)).toBeVisible();
		},
	);

	it('should show a generic error when restoring fails', async () => {
		const { catalog }: Shown = show({ collectorAlert: 'missing_collector' });
		catalog.updateCollector.mockRejectedValue(new Error('detalhe'));

		await click(button(texts.monitoring.restore));

		expect(screen.getByText(texts.projects.genericError)).toBeVisible();
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
	});
});
