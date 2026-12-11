import type { Locator, Page } from '@playwright/test';
import { COLLECTOR_VERSION } from '../src/contract/version';
import { expect, expectNoSeriousViolations, test } from './support';

const ADDRESS: string = '/?demo=1#/p/demo/monitoramento';
const INSTALLED: string = 'Instalado: a próxima sessão do Claude Code já será registrada';
const HISTORY: string = 'Apagar também o histórico de execuções';
const GITIGNORE_LINES: readonly string[] = [
	'events/',
	'collector-errors.log',
	'settings.json.agent-vision.bak',
];
const CREATED: string[] = [
	'Criar .claude/agent-vision/collector.mjs',
	'Criar .claude/agent-vision/events',
	'Criar .claude/agent-vision/.gitignore',
	'Criar .claude/settings.json',
];
const MAXIMUM_TABS: number = 30;

const button = (page: Page, name: string): Locator =>
	page.getByRole('button', { name, exact: true });

const preview = (page: Page, name: string): Locator => page.getByRole('article', { name });

const state = (page: Page): Locator =>
	page.getByRole('article', { name: 'Estado do monitoramento' });

const files = (page: Page): Locator =>
	page.getByRole('list', { name: 'Arquivos' }).getByRole('listitem');

async function open(page: Page): Promise<void> {
	await page.goto(ADDRESS);
	await expect(state(page)).toContainText('Não instalado');
}

async function installDemo(page: Page): Promise<void> {
	await button(page, 'Instalar').click();
	await button(page, 'Confirmar instalação').click();
	await expect(page.getByRole('status')).toHaveText(INSTALLED);
}

async function reachByTab(page: Page, target: Locator): Promise<void> {
	for (let presses: number = 0; presses < MAXIMUM_TABS; presses += 1) {
		await page.keyboard.press('Tab');
		const focused: boolean = await target.evaluate(
			(element: Element): boolean => element === document.activeElement,
		);
		if (focused) {
			break;
		}
	}
	await expect(target).toBeFocused();
	await expect(target).toBeInViewport();
}

test('should show the not installed state and the install button when the project has no monitoring', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);

	await expect(button(page, 'Instalar')).toBeEnabled();
	await expect(button(page, 'Remover')).toHaveCount(0);
	await expect(button(page, 'Atualizar')).toHaveCount(0);
});

test('should show only added lines, the files and checked .gitignore lines when previewing the installation', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await button(page, 'Instalar').click();
	const card: Locator = preview(page, 'Prévia da instalação');

	await expect(card.getByText(/^\d+ linhas adicionadas, 0 linhas removidas$/)).toBeVisible();
	const diff: Locator = card.getByRole('region', { name: 'Mudanças em .claude/settings.json' });
	await expect(diff).toContainText('SessionStart');
	await expect(diff).toContainText('SessionEnd');
	await expect(files(page)).toHaveText(CREATED);
	for (const line of GITIGNORE_LINES) {
		await expect(card.getByRole('checkbox', { name: line })).toBeChecked();
	}

	await card.getByRole('checkbox', { name: 'events/' }).uncheck();
	await expect(card.getByRole('checkbox', { name: 'events/' })).not.toBeChecked();
	await expect(files(page)).toHaveText(CREATED);
	for (const line of GITIGNORE_LINES.slice(1)) {
		await card.getByRole('checkbox', { name: line }).uncheck();
	}
	await expect(files(page)).toHaveText(
		CREATED.filter((item: string): boolean => !item.endsWith('.gitignore')),
	);
});

test('should change nothing when the preview is cancelled', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await button(page, 'Instalar').click();
	await button(page, 'Cancelar').click();

	await expect(preview(page, 'Prévia da instalação')).toHaveCount(0);
	await expect(page.getByText(INSTALLED)).toHaveCount(0);
	await expect(state(page)).toContainText('Não instalado');
	await button(page, 'Instalar').click();
	await expect(files(page)).toHaveText(CREATED);
});

test('should install the collector bundled in the build and show a message when confirmed', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await installDemo(page);

	await expect(state(page).getByText('Instalado', { exact: true })).toBeVisible();
	await expect(state(page)).toContainText(
		`Coletor do projeto: ${COLLECTOR_VERSION}. Coletor deste app: ${COLLECTOR_VERSION}.`,
	);
	await expect(button(page, 'Instalar')).toHaveCount(0);
	await expect(button(page, 'Atualizar')).toHaveCount(0);
	await expect(button(page, 'Remover')).toBeEnabled();
});

test('should leave history unchecked and change nothing when the removal preview is cancelled', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await installDemo(page);
	await button(page, 'Remover').click();
	const card: Locator = preview(page, 'Prévia da remoção');
	const history: Locator = card.getByRole('checkbox', { name: HISTORY });
	const events: Locator = files(page).filter({ hasText: '.claude/agent-vision/events' });

	await expect(history).not.toBeChecked();
	await expect(events).toHaveCount(0);
	await history.check();
	await expect(events).toHaveText('Apagar .claude/agent-vision/events');
	await history.uncheck();
	await expect(events).toHaveCount(0);

	await button(page, 'Cancelar').click();
	await expect(card).toHaveCount(0);
	await expect(state(page).getByText('Instalado', { exact: true })).toBeVisible();
});

for (const deleteHistory of [false, true]) {
	test(`should ${deleteHistory ? 'delete' : 'keep'} the events/ folder when removing ${deleteHistory ? 'with' : 'without'} history deletion`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await open(page);
		await installDemo(page);
		await button(page, 'Remover').click();
		if (deleteHistory) {
			await page.getByRole('checkbox', { name: HISTORY }).check();
			await expect(files(page).filter({ hasText: 'agent-vision/events' })).toHaveCount(1);
		}
		await button(page, 'Confirmar remoção').click();

		await expect(page.getByRole('status')).toHaveText('Monitoramento removido');
		await expect(state(page)).toContainText('Não instalado');
		await button(page, 'Instalar').click();
		await expect(
			files(page).filter({ hasText: 'Criar .claude/agent-vision/events' }),
		).toHaveCount(deleteHistory ? 1 : 0);
	});
}

test('should install and remove with focus following along when using only the keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/?demo=1');
	await reachByTab(page, page.getByRole('link', { name: 'Configurar monitoramento' }));
	await page.keyboard.press('Enter');
	await expect(state(page)).toContainText('Não instalado');

	await reachByTab(page, button(page, 'Instalar'));
	await page.keyboard.press('Enter');
	await expect(preview(page, 'Prévia da instalação')).toBeFocused();
	await reachByTab(page, page.getByRole('region', { name: 'Mudanças em .claude/settings.json' }));
	for (const line of GITIGNORE_LINES) {
		await reachByTab(page, page.getByRole('checkbox', { name: line }));
	}
	await page.keyboard.press('Space');
	await expect(
		page.getByRole('checkbox', { name: 'settings.json.agent-vision.bak' }),
	).not.toBeChecked();
	await reachByTab(page, button(page, 'Confirmar instalação'));
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status')).toHaveText(INSTALLED);
	await expect(page.locator(':focus')).toContainText(INSTALLED);

	await reachByTab(page, button(page, 'Remover'));
	await page.keyboard.press('Enter');
	await expect(preview(page, 'Prévia da remoção')).toBeFocused();
	const history: Locator = page.getByRole('checkbox', { name: HISTORY });
	await reachByTab(page, history);
	await page.keyboard.press('Space');
	await expect(history).toBeChecked();
	await expect(history).toBeFocused();
	await reachByTab(page, button(page, 'Confirmar remoção'));
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status')).toHaveText('Monitoramento removido');
});

for (const theme of ['claro', 'escuro'] as const) {
	test(`should have no serious accessibility violations in the monitoring flow when the theme is ${theme === 'claro' ? 'light' : 'dark'}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await open(page);
		if (theme === 'escuro') {
			await button(page, 'Usar tema escuro').click();
			await page.mouse.move(0, 700);
		}
		await expect(page.locator('html')).toHaveAttribute(
			'data-theme',
			theme === 'claro' ? 'light' : 'dark',
		);
		await expectNoSeriousViolations(page);

		await button(page, 'Instalar').click();
		await expect(preview(page, 'Prévia da instalação')).toBeVisible();
		await expectNoSeriousViolations(page);

		await button(page, 'Confirmar instalação').click();
		await expect(page.getByRole('status')).toHaveText(INSTALLED);
		await expectNoSeriousViolations(page);

		await button(page, 'Remover').click();
		await page.getByRole('checkbox', { name: HISTORY }).check();
		await expect(files(page).filter({ hasText: 'agent-vision/events' })).toHaveCount(1);
		await expectNoSeriousViolations(page);

		await button(page, 'Confirmar remoção').click();
		await expect(page.getByRole('status')).toHaveText('Monitoramento removido');
		await expectNoSeriousViolations(page);
	});
}

test('should keep the status region in the accessibility tree when the screen opens and the install preview is cancelled', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await expect(page.getByRole('status')).toHaveCount(1);

	await button(page, 'Instalar').click();
	await expect(preview(page, 'Prévia da instalação')).toBeVisible();
	await expect(page.getByRole('status')).toHaveCount(1);

	await button(page, 'Cancelar').click();
	await expect(preview(page, 'Prévia da instalação')).toHaveCount(0);
	await expect(page.getByRole('status')).toHaveCount(1);
});

test('should offer neither install nor removal when demo mode is off', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/demo/monitoramento');

	await expect(page.getByRole('heading', { level: 1, name: 'Monitoramento' })).toBeVisible();
	await expect(
		page.getByText('Projeto não encontrado neste navegador.', { exact: false }),
	).toBeVisible();
	await expect(button(page, 'Instalar')).toHaveCount(0);
	await expect(button(page, 'Remover')).toHaveCount(0);
});
