import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MonitoringStatus, OpenedProject } from '../../../application/project-catalog';
import { App } from '../../shell/app/app';
import {
	click,
	fakeCatalog,
	openedProject,
	readyResult,
	stubDialog,
	targetOf,
	type FakeCatalog,
} from '../../test-support';
import { texts } from '../../texts';

const { statuses } = texts.projects;

async function open(
	status: MonitoringStatus,
	collectorAlert: OpenedProject['monitoring']['collectorAlert'] = null,
): Promise<FakeCatalog> {
	const catalog: FakeCatalog = fakeCatalog(readyResult({ status, collectorAlert }));
	window.location.hash = '#/p/p1/monitoramento';
	render(<App supported catalog={catalog} />);
	await screen.findByRole('article', { name: texts.monitoring.stateTitle });
	return catalog;
}

const situation = (): HTMLElement =>
	screen.getByRole('article', { name: texts.monitoring.stateTitle });
const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const noButton = (name: string): void => {
	expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
};

beforeAll(stubDialog);

afterEach(() => {
	window.location.hash = '';
});

describe('Monitoring screen', () => {
	it('should display the project and offer to configure again and remove when configured', async () => {
		const catalog: FakeCatalog = await open('configured');

		expect(screen.getByText(texts.monitoring.project('loja'))).toBeVisible();
		expect(situation()).toHaveTextContent(statuses.configured);
		expect(button(texts.setup.remove)).toBeEnabled();

		await click(button(texts.projects.configureAgain));

		expect(catalog.pickRoot).toHaveBeenCalledExactlyOnceWith(targetOf());
	});

	it('should offer to configure or unlist, without removal, when not configured', async () => {
		await open('not_configured');

		expect(situation()).toHaveTextContent(statuses.notConfigured);
		expect(button(texts.projects.configure)).toBeEnabled();
		expect(button(texts.projects.unlist)).toBeEnabled();
		noButton(texts.setup.remove);
	});

	it('should hide the removal and offer to reload when the page is old', async () => {
		await open('stale_app');

		expect(situation()).toHaveTextContent(statuses.reload);
		expect(button(texts.setup.reload)).toBeVisible();
		noButton(texts.setup.remove);
	});

	it('should alert about a changed collector and offer to restore it', async () => {
		await open('collector_changed', 'collector_changed');

		expect(screen.getByRole('alert')).toHaveTextContent(texts.monitoring.changedText);
		expect(button(texts.monitoring.restore)).toBeVisible();
		expect(button(texts.setup.remove)).toBeVisible();
	});

	it('should read the situation again after the collector is updated', async () => {
		const catalog: FakeCatalog = await open('collector_outdated');
		catalog.open.mockResolvedValue(readyResult());

		await click(button(texts.monitoring.updateCollector));
		await click(button(texts.monitoring.update));

		expect(situation()).toHaveTextContent(statuses.configured);
		expect(catalog.pickRoot).not.toHaveBeenCalled();
	});

	it('should explain the refusal in terms of removal when the root is refused', async () => {
		const catalog: FakeCatalog = await open('configured');
		catalog.pickRoot.mockResolvedValue({ status: 'claude_folder' });

		await click(button(texts.setup.remove));

		expect(screen.getByRole('alert')).toHaveTextContent('Nada foi apagado.');
	});

	it('should be reachable from the demo project card', async () => {
		window.location.hash = '#/';
		render(<App supported demo={openedProject({}, { id: 'demo' })} />);

		fireEvent.click(screen.getByRole('link', { name: texts.projects.settingsOf('loja') }), {
			button: 0,
		});

		expect(await screen.findByText(texts.monitoring.demoNotice)).toBeVisible();
		expect(window.location.hash).toBe('#/p/demo/monitoramento');
	});

	it('should say nothing is written and offer no write action in demo mode', () => {
		window.location.hash = '#/p/demo/monitoramento';

		render(<App supported demo={openedProject({}, { id: 'demo' })} />);

		expect(screen.getByText(texts.monitoring.demoNotice)).toBeVisible();
		noButton(texts.setup.remove);
		noButton(texts.projects.configureAgain);
	});
});
