import { readFileSync } from 'node:fs';
import type { BrowserContext, Locator, Page } from '@playwright/test';
import {
	addProject,
	card,
	choose,
	forceQuery,
	forceRequest,
	openOffice,
	pickerLog,
	readBytes,
	readDisk,
	replaceDirectoryPicker,
	seed,
	type Disk,
	type PickerLog,
} from './projects-harness';
import { expect, expectNoSeriousViolations, test } from './support';

const thirdParty: string = readFileSync(
	new URL('../fixtures/settings/third-party.json', import.meta.url),
	'utf8',
);

const PROJECTS: Disk = {
	'loja/.claude/agents/revisor.md': 'agente sintético',
	'loja/.claude/agents/testador.md': 'agente sintético',
	'loja/.claude/agents/notas.txt': 'não é agente',
	'loja/README.md': 'fora da pasta .claude',
	'api/.claude/agents/unico.md': 'agente sintético',
	'vazio/.claude/settings.json': '{}\n',
};

const MARKERS: [string, Disk][] = [
	['.credentials.json', { 'casa/.claude/.credentials.json': '{"token":"sintetico"}' }],
	['history.jsonl', { 'casa/.claude/history.jsonl': '{}\n' }],
	['projects/', { 'casa/.claude/projects/p/sessao.jsonl': '{}\n' }],
];

const encoded = (text: string): number[] => [...new TextEncoder().encode(text)];
const BOM: number[] = [0xef, 0xbb, 0xbf];
const LATIN1_SETTINGS: number[] = [...encoded('{"model":"'), 0xe9, ...encoded('"}')];
const ENCODING_MESSAGE: RegExp = /settings\.json não está em UTF-8/;

const nameDialog = (page: Page): Locator => page.getByRole('dialog', { name: 'Adicionar projeto' });
const accessDialog = (page: Page): Locator =>
	page.getByRole('alertdialog', { name: 'Liberar acesso' });
const anyDialog = (page: Page): Locator =>
	page.getByRole('dialog').or(page.getByRole('alertdialog'));
const nameField = (page: Page): Locator => page.getByRole('textbox', { name: 'Nome do projeto' });
const confirmName = (page: Page): Locator =>
	page.getByRole('button', { name: 'Adicionar', exact: true });
const cards = (page: Page): Locator => page.getByRole('article');
const emptyMessage = (page: Page): Locator => page.getByText(/Nenhum projeto ainda/);

test.beforeEach(
	async ({ context, page }: { context: BrowserContext; page: Page }): Promise<void> => {
		await replaceDirectoryPicker(context);
		await page.goto('/');
		await expect(emptyMessage(page)).toBeVisible();
		await seed(page, PROJECTS);
	},
);

test('should add the project asking read and write access only to the .claude folder', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	const before: Disk = await readDisk(page);
	await choose(page, 'loja/.claude');
	await openOffice(page).click();
	await expect(nameDialog(page)).toBeVisible();
	await expect(nameField(page)).toBeFocused();
	expect((await pickerLog(page)).requests).toEqual([]);

	await nameField(page).fill('Loja Web');
	await confirmName(page).click();

	await expect(card(page, 'Loja Web')).toContainText('1º');
	await expect(card(page, 'Loja Web')).toContainText('2 agentes');
	const log: PickerLog = await pickerLog(page);
	expect(log.pickerOptions).toEqual([{ mode: 'read' }]);
	expect(log.requests).toEqual([{ name: '.claude', mode: 'readwrite', userActivation: true }]);
	expect(await readDisk(page)).toEqual(before);
});

test('should refuse a folder not named .claude without reading anything from it', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, 'loja');

	await openOffice(page).click();

	const alert: Locator = page.getByRole('alert');
	await expect(alert).toContainText('A pasta "loja" não foi aceita e nada dela foi lido');
	await expect(alert).toContainText('Escolha a pasta .claude que fica dentro do seu projeto');
	await expect(anyDialog(page)).toHaveCount(0);
	const log: PickerLog = await pickerLog(page);
	expect(log.reads).toEqual([]);
	expect(log.requests).toEqual([]);

	await page.reload();
	await expect(emptyMessage(page)).toBeVisible();
});

for (const [marker, files] of MARKERS) {
	test(`should refuse the global folder without opening anything when it has ${marker}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await seed(page, { 'casa/.claude/agents/a.md': 'sintético', ...files });
		const before: Disk = await readDisk(page);
		await choose(page, 'casa/.claude');

		await openOffice(page).click();

		await expect(page.getByRole('alert')).toContainText(
			'Esta é a .claude global do seu usuário e não foi aceita.',
		);
		await expect(anyDialog(page)).toHaveCount(0);
		const log: PickerLog = await pickerLog(page);
		expect(log.requests).toEqual([]);
		expect(log.reads.length).toBeGreaterThan(0);
		expect(
			log.reads.filter(
				(read: string): boolean =>
					!/^getFileHandle \.claude\/(\.credentials\.json|history\.jsonl|projects)$/.test(
						read,
					),
			),
		).toEqual([]);
		expect(await readDisk(page)).toEqual(before);
		await page.reload();
		await expect(emptyMessage(page)).toBeVisible();
	});
}

test('should block monitoring without writing when settings.json is not UTF-8', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await seed(page, { 'loja/.claude/settings.json': LATIN1_SETTINGS });
	const before: Disk = await readDisk(page);
	await addProject(page, 'loja/.claude', 'loja');

	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();

	await expect(page.getByRole('listitem').filter({ hasText: ENCODING_MESSAGE })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Verificar de novo' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Instalar' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Remover' })).toHaveCount(0);
	expect(await readDisk(page)).toEqual(before);
	expect(await readBytes(page, 'loja/.claude/settings.json')).toEqual(LATIN1_SETTINGS);

	await seed(page, { 'loja/.claude/settings.json': '{}\n' });
	await page.getByRole('button', { name: 'Verificar de novo' }).click();
	await expect(page.getByRole('button', { name: 'Instalar' })).toBeVisible();
});

test('should write nothing when settings.json stops being UTF-8 after the preview', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await seed(page, { 'loja/.claude/settings.json': '{}\n' });
	await addProject(page, 'loja/.claude', 'loja');
	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
	await page.getByRole('button', { name: 'Instalar' }).click();
	await expect(page.getByRole('article', { name: 'Prévia da instalação' })).toBeVisible();
	await seed(page, { 'loja/.claude/settings.json': LATIN1_SETTINGS });
	const before: Disk = await readDisk(page);

	await page.getByRole('button', { name: 'Confirmar instalação' }).click();

	await expect(page.getByRole('alert')).toContainText('Nada foi gravado.');
	await expect(page.getByRole('listitem').filter({ hasText: ENCODING_MESSAGE })).toBeVisible();
	expect(await readDisk(page)).toEqual(before);
	expect(await readBytes(page, 'loja/.claude/settings.json')).toEqual(LATIN1_SETTINGS);
});

test('should keep the byte order mark in settings.json and in the backup when installing', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	const original: number[] = [...BOM, ...encoded(thirdParty)];
	await seed(page, { 'loja/.claude/settings.json': original });
	await addProject(page, 'loja/.claude', 'loja');
	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
	await page.getByRole('button', { name: 'Instalar' }).click();

	await page.getByRole('button', { name: 'Confirmar instalação' }).click();
	await expect(page.getByRole('status')).toContainText('Instalado:');

	expect(
		await readBytes(page, 'loja/.claude/agent-vision/settings.json.agent-vision.bak'),
	).toEqual(original);
	const installed: number[] = await readBytes(page, 'loja/.claude/settings.json');
	expect(installed.slice(0, 3)).toEqual(BOM);
	expect(installed.slice(3, 6)).not.toEqual(BOM);

	await page.getByRole('button', { name: 'Remover' }).click();
	await page.getByRole('button', { name: 'Confirmar remoção' }).click();
	await expect(page.getByRole('status')).toHaveText('Monitoramento removido');
	expect(await readBytes(page, 'loja/.claude/settings.json')).toEqual(original);
});

test('should add the project and tell where to create agents when there is no agents folder', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await addProject(page, 'vazio/.claude', 'sem-time');

	await expect(page.getByRole('status')).toContainText(
		'Nenhum agente encontrado em sem-time. Crie cada agente como um arquivo .md em .claude/agents/',
	);
	await expect(card(page, 'sem-time')).toContainText('0 agentes');
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('should open the existing project instead of duplicating it when the folder is chosen again', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await addProject(page, 'loja/.claude', 'loja');
	await page.reload();
	await expect(card(page, 'loja')).toContainText('2 agentes');

	await openOffice(page).click();

	await expect(page.getByRole('heading', { level: 1, name: 'Monitoramento' })).toBeVisible();
	await expect(page.getByText('Projeto loja. Nada é alterado')).toBeVisible();
	await expect(anyDialog(page)).toHaveCount(0);
	await page.getByRole('link', { name: 'agent-vision' }).click();
	await expect(cards(page)).toHaveCount(1);
});

test('should keep one floor per folder when two projects have a .claude folder', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await addProject(page, 'loja/.claude', 'loja');
	await addProject(page, 'api/.claude', 'api');
	await page.reload();

	await expect(cards(page)).toHaveCount(2);
	await expect(cards(page).nth(0)).toContainText('2º');
	await expect(cards(page).nth(0)).toContainText('api');
	await expect(cards(page).nth(0)).toContainText('1 agente');
	await expect(cards(page).nth(1)).toContainText('1º');
	await expect(cards(page).nth(1)).toContainText('2 agentes');
});

test('should add nothing and show no message when the picker is cancelled', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, null);

	await openOffice(page).click();

	await expect.poll(async () => (await pickerLog(page)).pickerOptions.length).toBe(1);
	await expect(anyDialog(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(page.getByRole('status')).toHaveText('');
	await expect(emptyMessage(page)).toBeVisible();
});

test('should add nothing and show no message when the name dialog is cancelled', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, 'loja/.claude');
	await openOffice(page).click();
	await expect(nameDialog(page)).toBeVisible();
	await expect(nameField(page)).toBeFocused();

	await page.keyboard.press('Escape');

	await expect(anyDialog(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(openOffice(page)).toBeFocused();
	expect((await pickerLog(page)).requests).toEqual([]);
	await page.reload();
	await expect(emptyMessage(page)).toBeVisible();
});

test('should add nothing and show no message when the permission is denied', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, 'loja/.claude');
	await forceRequest(page, 'denied');
	await openOffice(page).click();
	await nameField(page).fill('loja');

	await confirmName(page).click();

	await expect(anyDialog(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(page.getByRole('status')).toHaveText('');
	await expect(cards(page)).toHaveCount(0);
	await page.reload();
	await expect(emptyMessage(page)).toBeVisible();
});

test('should keep the dialog open when the name is blank', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, 'loja/.claude');
	await openOffice(page).click();
	await nameField(page).fill('   ');

	await confirmName(page).click();

	await expect(nameDialog(page)).toBeVisible();
	expect((await pickerLog(page)).requests).toEqual([]);
});

test('should add a project and return focus to the open button when using only the keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await choose(page, 'loja/.claude');
	await openOffice(page).focus();
	await page.keyboard.press('Enter');
	await expect(nameField(page)).toBeFocused();
	await page.keyboard.type('loja');
	await page.keyboard.press('Enter');

	await expect(card(page, 'loja')).toContainText('2 agentes');
	await expect(openOffice(page)).toBeFocused();

	const link: Locator = page.getByRole('link', { name: 'Configurar monitoramento' });
	await page.keyboard.press('Shift+Tab');
	await expect(link).toBeFocused();
	await expect(link).toHaveCSS('outline-style', 'solid');
	await page.keyboard.press('Enter');
	await expect(page.getByText('Projeto loja.')).toBeVisible();
});

test('should release access through a confirmation when the added folder lost permission', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await addProject(page, 'loja/.claude', 'loja');
	await forceQuery(page, 'prompt');
	await page.reload();
	await expect(card(page, 'loja')).toContainText('permissão da pasta expirou');

	await openOffice(page).click();
	await expect(accessDialog(page)).toContainText('O projeto loja já foi adicionado.');
	await expect(page.getByRole('button', { name: 'Liberar acesso' })).toBeFocused();
	await page.getByRole('button', { name: 'Cancelar' }).click();
	await expect(anyDialog(page)).toHaveCount(0);
	await expect(openOffice(page)).toBeFocused();
	expect((await pickerLog(page)).requests).toEqual([]);

	await forceRequest(page, 'denied');
	await openOffice(page).click();
	await page.getByRole('button', { name: 'Liberar acesso' }).click();
	await expect(anyDialog(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(card(page, 'loja')).toContainText('permissão da pasta expirou');

	await forceRequest(page, null);
	await openOffice(page).click();
	await page.getByRole('button', { name: 'Liberar acesso' }).click();
	await expect(page.getByText('Projeto loja.')).toBeVisible();
	expect((await pickerLog(page)).requests.at(-1)).toEqual({
		name: '.claude',
		mode: 'readwrite',
		userActivation: true,
	});
	await page.getByRole('link', { name: 'agent-vision' }).click();
	await expect(cards(page)).toHaveCount(1);
	await expect(card(page, 'loja')).toContainText('2 agentes');
});

test('should offer no write action on the monitoring screen when the permission expired', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await addProject(page, 'loja/.claude', 'loja');
	await forceQuery(page, 'prompt');
	await page.reload();

	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();

	await expect(page.getByRole('alert')).toContainText('precisa ser autorizada de novo');
	await expect(page.getByRole('button', { name: 'Instalar' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Voltar para Projetos' })).toBeVisible();
});

test('should inform that the project was not found when the id is unknown', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/inexistente/monitoramento');

	await expect(page.getByText('Projeto não encontrado neste navegador.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Instalar' })).toHaveCount(0);
});

test('should write only settings.json and agent-vision/ when installing and removing monitoring', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await seed(page, { 'loja/.claude/settings.json': thirdParty });
	const before: Disk = await readDisk(page);
	await addProject(page, 'loja/.claude', 'loja');
	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
	await expect(page.getByText(/Modo demonstração/)).toHaveCount(0);

	await page.getByRole('button', { name: 'Instalar' }).click();
	await expect(page.getByRole('article', { name: 'Prévia da instalação' })).toBeVisible();
	expect(await readDisk(page)).toEqual(before);
	await page.getByRole('button', { name: 'Confirmar instalação' }).click();
	await expect(page.getByRole('status')).toContainText('Instalado:');

	const installed: Disk = await readDisk(page);
	const changed = (disk: Disk): string[] =>
		Object.keys({ ...before, ...disk }).filter(
			(path: string): boolean => before[path] !== disk[path],
		);
	expect(changed(installed)).toContain('loja/.claude/settings.json');
	expect(changed(installed)).toContain('loja/.claude/agent-vision/collector.mjs');
	expect(
		changed(installed).filter(
			(path: string): boolean =>
				path !== 'loja/.claude/settings.json' &&
				!path.startsWith('loja/.claude/agent-vision/'),
		),
	).toEqual([]);
	expect(installed['loja/.claude/agent-vision/collector.mjs']).toBe(
		readFileSync(new URL('../generated/collector.mjs', import.meta.url), 'utf8'),
	);
	expect(installed['loja/.claude/agent-vision/settings.json.agent-vision.bak']).toBe(thirdParty);
	expect(installed['loja/.claude/settings.json']).toContain('guarda-sintetica');

	await page.reload();
	await expect(page.getByRole('button', { name: 'Remover' })).toBeVisible();
	await page.getByRole('button', { name: 'Remover' }).click();
	await page.getByRole('checkbox', { name: 'Apagar também o histórico de execuções' }).check();
	await page.getByRole('button', { name: 'Confirmar remoção' }).click();
	await expect(page.getByRole('status')).toHaveText('Monitoramento removido');

	const removed: Disk = await readDisk(page);
	expect(JSON.parse(removed['loja/.claude/settings.json'] ?? 'null')).toEqual(
		JSON.parse(thirdParty),
	);
	expect(
		changed(removed).filter(
			(path: string): boolean =>
				path !== 'loja/.claude/settings.json' &&
				!path.startsWith('loja/.claude/agent-vision/'),
		),
	).toEqual([]);
});

test('should keep the open button reachable without page scroll when there are many projects', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const long: string = 'projeto-com-um-nome-sintetico-muito-longo-'.repeat(4);
	const files: Disk = {};
	for (let index: number = 0; index < 9; index += 1) {
		files[`p${index}/.claude/agents/a.md`] = 'sintético';
	}
	await seed(page, files);
	for (let index: number = 0; index < 9; index += 1) {
		await addProject(page, `p${index}/.claude`, index === 8 ? long : `projeto ${index}`);
	}

	await expect(cards(page)).toHaveCount(9);
	await expect(openOffice(page)).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
	expect(
		await page.evaluate((): number[] => [
			document.documentElement.scrollWidth - window.innerWidth,
			document.documentElement.scrollHeight - window.innerHeight,
		]),
	).toEqual([0, 0]);
	const oldest: Locator = card(page, 'projeto 0');
	await oldest.scrollIntoViewIfNeeded();
	await expect(oldest).toBeInViewport({ ratio: 1 });
});

for (const theme of ['claro', 'escuro'] as const) {
	test(`should have no serious accessibility violations in the project states when the theme is ${theme === 'claro' ? 'light' : 'dark'}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		if (theme === 'escuro') {
			await page.getByRole('button', { name: 'Usar tema escuro' }).click();
			await page.mouse.move(0, 700);
		}
		const check = async (): Promise<void> => {
			await expect(page.locator('html')).toHaveAttribute(
				'data-theme',
				theme === 'claro' ? 'light' : 'dark',
			);
			await expectNoSeriousViolations(page);
		};
		await check();

		await choose(page, 'loja');
		await openOffice(page).click();
		await expect(page.getByRole('alert')).toBeVisible();
		await check();

		await choose(page, 'vazio/.claude');
		await openOffice(page).click();
		await expect(nameDialog(page)).toBeVisible();
		await check();
		await nameField(page).fill('sem-time');
		await confirmName(page).click();
		await expect(card(page, 'sem-time')).toContainText('0 agentes');
		await expect(page.getByRole('status')).toContainText('Nenhum agente encontrado');
		await check();

		await forceQuery(page, 'prompt');
		await openOffice(page).click();
		await expect(accessDialog(page)).toBeVisible();
		await check();
		await page.getByRole('button', { name: 'Cancelar' }).click();

		await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
		await expect(page.getByRole('alert')).toContainText('precisa ser autorizada de novo');
		await check();

		await page.getByRole('link', { name: 'Voltar para Projetos' }).click();
		await expect(card(page, 'sem-time')).toContainText('permissão da pasta expirou');
		await page.mouse.move(0, 700);
		await check();
	});
}

for (const theme of ['claro', 'escuro'] as const) {
	test(`should have no serious accessibility violations in the refusal states when the theme is ${theme === 'claro' ? 'light' : 'dark'}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		if (theme === 'escuro') {
			await page.getByRole('button', { name: 'Usar tema escuro' }).click();
			await page.mouse.move(0, 700);
		}
		const check = async (): Promise<void> => {
			await expect(page.locator('html')).toHaveAttribute(
				'data-theme',
				theme === 'claro' ? 'light' : 'dark',
			);
			await expectNoSeriousViolations(page);
		};
		await seed(page, {
			'casa/.claude/history.jsonl': '{}\n',
			'loja/.claude/settings.json': LATIN1_SETTINGS,
		});

		await choose(page, 'casa/.claude');
		await openOffice(page).click();
		await expect(page.getByRole('alert')).toContainText('.claude global');
		await check();

		await addProject(page, 'loja/.claude', 'loja');
		await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
		await expect(page.getByText(ENCODING_MESSAGE)).toBeVisible();
		await page.mouse.move(0, 700);
		await check();
	});
}

async function expectModalAlert(page: Page, dialog: Locator, trigger: Locator): Promise<void> {
	await expect(dialog).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(await dialog.evaluate((element: Element): boolean => element.matches(':modal'))).toBe(
		true,
	);
	for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
		await page.keyboard.press(key);
		expect(
			await dialog.evaluate((element: Element): boolean =>
				element.contains(document.activeElement),
			),
			`focus inside after ${key}`,
		).toBe(true);
	}
	await expectNoSeriousViolations(page);
	await page.keyboard.press('Escape');
	await expect(anyDialog(page)).toHaveCount(0);
	await expect(trigger).toBeFocused();
}

for (const theme of ['claro', 'escuro'] as const) {
	test(`should confirm relinking and removal in accessible alert dialogs when the folder is gone and the theme is ${theme === 'claro' ? 'light' : 'dark'}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await addProject(page, 'loja/.claude', 'loja');
		await page.evaluate(async (): Promise<void> => {
			const root: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
			await root.removeEntry('loja', { recursive: true });
		});
		await page.goto('/');
		await page.reload();
		if (theme === 'escuro') {
			await page.getByRole('button', { name: 'Usar tema escuro' }).click();
			await page.mouse.move(0, 700);
		}
		await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'A pasta não está mais no lugar' }),
		).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute(
			'data-theme',
			theme === 'claro' ? 'light' : 'dark',
		);
		await expectNoSeriousViolations(page);

		const remove: Locator = page.getByRole('button', { name: 'Remover projeto' });
		await remove.focus();
		await page.keyboard.press('Enter');
		const removal: Locator = page.getByRole('alertdialog', { name: 'Remover projeto' });
		await expect(removal).toHaveAccessibleDescription(/Nenhum arquivo será apagado/);
		await expect(removal.getByRole('button', { name: 'Cancelar' })).toBeFocused();
		await expectModalAlert(page, removal, remove);

		await seed(page, { 'novo/.claude/agents/a.md': 'agente sintético' });
		await choose(page, 'novo/.claude');
		const relink: Locator = page.getByRole('button', { name: 'Escolher a pasta de novo' });
		await relink.focus();
		await page.keyboard.press('Enter');
		const access: Locator = accessDialog(page);
		await expect(access).toHaveAccessibleDescription(
			/A pasta escolhida passa a ser a do projeto loja/,
		);
		await expect(access.getByRole('button', { name: 'Liberar acesso' })).toBeFocused();
		await expectModalAlert(page, access, relink);
		expect((await pickerLog(page)).requests).toEqual([]);
	});
}
