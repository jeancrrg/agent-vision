import type { Locator, Page } from '@playwright/test';
import { expect, expectNoSeriousViolations, test } from './support';

const LIVE: string = '/?demo=1#/p/demo/ao-vivo';

interface Band {
	width: number;
	height: number;
	sidebar: number;
	panel: number;
	feed: number;
	sceneScale: number;
}

const bands: readonly Band[] = [
	{ width: 1440, height: 900, sidebar: 248, panel: 332, feed: 148, sceneScale: 1.5 },
	{ width: 1280, height: 800, sidebar: 232, panel: 312, feed: 124, sceneScale: 1.25 },
];

const tree = (page: Page): Locator => page.getByRole('region', { name: 'Árvore de chamadas' });
const sequence = (page: Page): Locator =>
	page.getByRole('region', { name: 'Sequência de chamadas' });
const team = (page: Page): Locator => page.getByRole('region', { name: 'Time', exact: true });
const feed = (page: Page): Locator => page.getByRole('region', { name: 'Feed de atividade' });
const summary = (page: Page): Locator => page.getByRole('region', { name: 'Resumo ao vivo' });
const counters = (page: Page): Locator => summary(page).getByRole('listitem');
const sessionSelect = (page: Page): Locator => page.getByRole('combobox', { name: 'Sessão' });
const detail = (page: Page): Locator => page.getByRole('dialog', { name: 'Detalhes de beta' });
const closeDetail = (page: Page): Locator => detail(page).getByRole('button', { name: 'Fechar' });
const node = (page: Page, description: string): Locator =>
	tree(page).getByRole('treeitem').filter({ hasText: description });
const sequenceCall = (page: Page, description: string): Locator =>
	sequence(page).getByRole('button').filter({ hasText: description });
const hash = (page: Page): string => new URL(page.url()).hash;

async function showTab(page: Page, name: 'Árvore' | 'Sequência'): Promise<void> {
	const tab: Locator = page.getByRole('tab', { name, exact: true });
	await tab.click();
	await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function open(page: Page): Promise<void> {
	await page.clock.install();
	await page.goto(LIVE);
	await expect(tree(page)).toBeVisible();
}

async function useDarkTheme(page: Page): Promise<void> {
	const light: string = await page
		.locator('body')
		.evaluate((body: HTMLElement): string => getComputedStyle(body).backgroundColor);
	await page.getByRole('button', { name: 'Usar tema escuro' }).click();
	await page.mouse.move(0, 700);
	await expect(page.locator('body')).not.toHaveCSS('background-color', light);
}

async function expectNoHorizontalScroll(page: Page): Promise<void> {
	expect(
		await page.evaluate(
			(): number =>
				document.documentElement.scrollWidth - document.documentElement.clientWidth,
		),
	).toBe(0);
}

async function sizeOf(locator: Locator): Promise<{ width: number; height: number }> {
	return locator.evaluate((element: Element): { width: number; height: number } => {
		const { width, height }: DOMRect = element.getBoundingClientRect();
		return { width: Math.round(width), height: Math.round(height) };
	});
}

for (const band of bands) {
	const { width, height } = band;

	test(`should lay out the columns with the measures of the screen spec at ${width}x${height}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.setViewportSize({ width, height });
		await open(page);

		expect((await sizeOf(summary(page))).height).toBe(64);
		expect((await sizeOf(team(page))).width).toBe(band.sidebar);
		const panel: Locator = page
			.getByRole('tablist', { name: 'Chamadas' })
			.locator('xpath=ancestor::div[3]');
		expect((await sizeOf(panel)).width).toBe(band.panel);
		expect((await sizeOf(feed(page))).height).toBe(band.feed);
		await expect
			.poll(async (): Promise<number> => (await sizeOf(page.locator('canvas'))).width)
			.toBeGreaterThanOrEqual(Math.floor(550 * band.sceneScale));
		expect((await sizeOf(page.locator('canvas'))).width).toBeLessThanOrEqual(
			Math.ceil(550 * band.sceneScale),
		);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`should have no serious accessibility violations at ${width}x${height} when the theme is ${theme}`, async ({
			page,
		}: {
			page: Page;
		}): Promise<void> => {
			await page.setViewportSize({ width, height });
			await open(page);
			if (theme === 'dark') await useDarkTheme(page);
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

			await expectNoHorizontalScroll(page);
			await expectNoSeriousViolations(page);

			await node(page, 'Ajustar a validação do token').click();
			await expect(closeDetail(page)).toBeFocused();
			await expect(detail(page)).toBeInViewport({ ratio: 1 });
			await expectNoHorizontalScroll(page);
			await expectNoSeriousViolations(page);
			await page.keyboard.press('Escape');
			await expect(detail(page)).toHaveCount(0);

			await showTab(page, 'Sequência');
			await expect(sequence(page)).toBeVisible();
			await expectNoSeriousViolations(page);

			await sessionSelect(page).selectOption({ index: 1 });
			await expect(counters(page).first()).toHaveText('0 ativos');
			await expectNoSeriousViolations(page);
		});
	}
}

test('should show the summary, team and call tree when a session is in progress', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);

	await expect(page.getByRole('combobox', { name: 'Projeto' })).toHaveAttribute(
		'title',
		'projeto-demo',
	);
	await expect(summary(page)).toContainText(/Time\s*principal/);
	await expect(counters(page)).toHaveText([
		'2 ativos',
		'8 chamadas',
		'198,1 mil tokens',
		'1 sem sinal',
	]);
	await expect(team(page).getByRole('group')).toHaveText([
		/^Ativos · 2/,
		/^Aguardando · 1/,
		/^Nunca chamados · 1/,
	]);
	await expect(team(page).getByRole('group', { name: 'Nunca chamados · 1' })).toContainText(
		/gamma\s*Na área de descanso/,
	);
	await expect(team(page).getByRole('group', { name: 'Aguardando · 1' })).toContainText(
		/orquestrador\s*Esperando 3 chamadas/,
	);
	await expect(team(page).getByRole('button', { name: /^beta/ })).toContainText(
		'teve chamada sem sinal',
	);

	await expect(tree(page).getByRole('tree')).toHaveCount(3);
	await expect(tree(page).locator('[data-call-id]')).toHaveCount(8);
	await expect(node(page, 'Ajustar a validação do token')).toHaveAttribute('aria-level', '2');
	await expect(node(page, 'Conferir os casos de expiração')).toHaveAttribute('aria-level', '3');
	await expect(tree(page)).not.toContainText('Chamador desconhecido');
	await expect(tree(page).getByRole('list', { name: 'Ainda não chamados' })).toContainText(
		'gamma',
	);
});

test('should count the running time and keep finished durations when time passes', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const running: Locator = node(page, 'Revisar o envio do link');
	const finished: Locator = node(page, 'Mapear o fluxo de entrada atual');
	await expect(running).toContainText(/Ativo 03:1\d/);
	await expect(finished).toContainText('Concluído 1m48s');
	await expect(finished).toContainText('38,6 mil tokens');
	await expect(node(page, 'Levantar os pontos de validação')).toContainText(
		'tokens indisponíveis',
	);

	await page.clock.fastForward('01:00');

	await expect(running).toContainText(/Ativo 04:1\d/);
	await expect(finished).toContainText('Concluído 1m48s');
});

test('should separate the state from the time in the accessible name of a call', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);

	await expect(node(page, 'Mapear o fluxo de entrada atual')).toHaveAccessibleName(
		/^alpha\s+Mapear o fluxo de entrada atual\s+38,6 mil tokens\s+Concluído\s+1m48s$/,
	);
});

test('should navigate and collapse the call tree when using only the keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const parent: Locator = node(page, 'Ajustar a validação do token');
	const child: Locator = node(page, 'Conferir os casos de expiração');

	await parent.focus();
	await page.keyboard.press('ArrowRight');
	await expect(child).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(parent).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(parent).toHaveAttribute('aria-expanded', 'false');
	await expect(child).toHaveCount(0);
	await page.keyboard.press('ArrowRight');
	await expect(parent).toHaveAttribute('aria-expanded', 'true');
	await expect(child).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('should collapse the children without opening the details when the chevron is clicked', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const parent: Locator = node(page, 'Ajustar a validação do token');

	await parent.locator('..').locator('[data-tree-toggle]').click();

	await expect(parent).toHaveAttribute('aria-expanded', 'false');
	await expect(parent).toBeFocused();
	await expect(node(page, 'Conferir os casos de expiração')).toHaveCount(0);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(hash(page)).toBe('#/p/demo/ao-vivo');
});

test('should list the calls in start order with parallel, repeated and automatic marks', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await showTab(page, 'Sequência');

	await expect(sequence(page).getByRole('heading', { level: 3 })).toHaveText([
		/^Pedido 1 · \d{2}:\d{2}$/,
		/^Pedido 2 · \d{2}:\d{2}$/,
		/^automático · \d{2}:\d{2}$/,
	]);
	await expect(sequence(page).getByRole('button')).toHaveText([
		/^1\s*alpha.*Mapear o fluxo/,
		/^2\s*beta.*Montar a tela/,
		/^3\s*alpha.*Levantar os pontos.*2ª chamada/,
		/^4\s*beta.*Criar o ponto.*2ª chamada/,
		/^5\s*alpha.*Revisar o envio.*3ª chamada/,
		/^6\s*beta.*Ajustar a validação.*3ª chamada/,
		/^7\s*alpha.*Conferir os casos.*via beta.*4ª chamada.*aninhada/,
		/^8\s*alpha.*Resumir o resultado.*5ª chamada/,
	]);

	await expect(sequence(page).getByRole('list', { name: 'em paralelo' })).toHaveCount(0);
	const buttons: Locator = sequence(page).getByRole('button');
	const tagged: readonly boolean[] = [false, false, true, true, true, true, false, false];
	for (const [index, parallel] of tagged.entries()) {
		const call: Locator = buttons.nth(index);
		if (parallel) {
			await expect(call).toHaveAccessibleName(/em paralelo/);
			await expect(call.getByText('em paralelo', { exact: true })).toBeVisible();
		} else {
			await expect(call).not.toHaveAccessibleName(/em paralelo/);
			await expect(call.getByText('em paralelo', { exact: true })).toHaveCount(0);
		}
	}

	const boxes: { x: number; y: number }[] = await sequence(page)
		.getByRole('list', { name: /^Pedido 2/ })
		.getByRole('button')
		.evaluateAll((items: Element[]): { x: number; y: number }[] =>
			items.map((item: Element): { x: number; y: number } => {
				const { x, y }: DOMRect = item.getBoundingClientRect();
				return { x, y };
			}),
		);
	expect(boxes).toHaveLength(5);
	for (const [index, box] of boxes.entries()) {
		const previous: { x: number; y: number } | undefined = boxes[index - 1];
		if (!previous) continue;
		expect(box.x).toBe(previous.x);
		expect(box.y).toBeGreaterThan(previous.y);
	}
});

test('should switch between the sessions in progress when another one is chosen', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await expect(sessionSelect(page).getByRole('option')).toHaveText([/· ao vivo$/, /· ao vivo$/]);

	await sessionSelect(page).selectOption('demo-2');

	await expect(counters(page)).toHaveText([
		'0 ativos',
		'2 chamadas',
		'21,9 mil tokens',
		'1 sem sinal',
	]);
	await expect(node(page, 'Escrever o guia de uso')).toContainText('Concluído 4m00s');
	await expect(node(page, 'Atualizar os exemplos do guia')).toContainText('Sem sinal');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('button')).toHaveCount(2);
	expect(hash(page)).toBe('#/p/demo/ao-vivo?sessao=demo-2');

	await page.reload();

	await expect(sessionSelect(page)).toHaveValue('demo-2');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('button')).toHaveCount(2);
});

test('should filter the team by counter and keep the filter after a reload', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const lost: Locator = summary(page).getByRole('button', { name: '1 sem sinal' });

	await lost.click();

	await expect(lost).toHaveAttribute('aria-pressed', 'true');
	expect(hash(page)).toBe('#/p/demo/ao-vivo?filtro=sem-sinal');
	await expect(team(page).getByRole('button')).toHaveText([/^beta/]);
	await expect(team(page)).not.toContainText('gamma');

	await page.reload();

	await expect(team(page).getByRole('button')).toHaveText([/^beta/]);
	await expectNoSeriousViolations(page);

	await lost.click();

	expect(hash(page)).toBe('#/p/demo/ao-vivo');
	await expect(team(page).getByRole('button')).toHaveCount(2);
});

test('should list the activity newest first and hide it when collapsed', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const rows: Locator = feed(page).getByRole('list', { name: 'Atividade' }).getByRole('button');
	await expect(rows.first()).toContainText(
		'alpha Chamado por orquestrador · Resumir o resultado em segundo plano',
	);
	await expect(rows.nth(1)).toContainText('alpha Terminou em 55s');

	await feed(page).getByRole('button', { name: 'Recolher' }).click();

	await expect(rows).toHaveCount(0);
	const expand: Locator = feed(page).getByRole('button', { name: 'Expandir' });
	await expect(expand).toHaveAttribute('aria-expanded', 'false');
	await expectNoSeriousViolations(page);

	await expand.click();

	await expect(rows.first()).toBeVisible();
});

test('should open the call details and return the focus when closing by keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await showTab(page, 'Sequência');
	const opener: Locator = sequenceCall(page, 'Criar o ponto');

	await opener.focus();
	await page.keyboard.press('Enter');

	await expect(closeDetail(page)).toBeFocused();
	await expect(detail(page)).toBeInViewport();
	await expect(detail(page)).toHaveAttribute('aria-modal', 'true');
	await expect(detail(page)).toContainText('Chamado por orquestrador');
	await expect(detail(page)).toContainText('Tokens de entrada8,2 mil');
	await expect(detail(page)).toContainText('Total61,7 mil');
	await expect(opener).toHaveAttribute('aria-current', 'true');
	expect(hash(page)).toBe('#/p/demo/ao-vivo?chamada=a4');

	await page.keyboard.press('Escape');

	await expect(detail(page)).toHaveCount(0);
	await expect(opener).toBeFocused();
	expect(hash(page)).toBe('#/p/demo/ao-vivo');

	await showTab(page, 'Árvore');
	await node(page, 'Criar o ponto').focus();
	await page.keyboard.press('Enter');
	await expect(node(page, 'Criar o ponto')).toHaveAttribute('aria-selected', 'true');
	await expect(closeDetail(page)).toBeFocused();
	await page.keyboard.press('Enter');

	await expect(detail(page)).toHaveCount(0);
	await expect(node(page, 'Criar o ponto')).toBeFocused();
});

test('should keep the focus inside the call details when tabbing', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await node(page, 'Criar o ponto').click();
	await expect(closeDetail(page)).toBeFocused();

	await page.keyboard.press('Tab');
	await expect(closeDetail(page)).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(closeDetail(page)).toBeFocused();
});

for (const origin of ['team list', 'activity feed'] as const) {
	test(`should return the focus to the ${origin} when the details opened from it are closed`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await open(page);
		const opener: Locator =
			origin === 'team list'
				? team(page).getByRole('button', { name: /^beta/ })
				: feed(page)
						.getByRole('button')
						.filter({ hasText: 'Ajustar a validação do token' });
		await opener.focus();
		await page.keyboard.press('Enter');
		await expect(closeDetail(page)).toBeFocused();
		await expect(opener).toHaveAttribute('aria-current', 'true');

		await page.keyboard.press('Escape');

		await expect(detail(page)).toHaveCount(0);
		await expect(opener).toBeFocused();
	});
}

test('should open the call details from the address and focus a call item when they are closed', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto(`${LIVE}?chamada=a4`);

	await expect(detail(page)).toContainText('Criar o ponto de acesso por link');
	await expect(closeDetail(page)).toBeFocused();
	await expect(node(page, 'Criar o ponto')).toHaveAttribute('aria-selected', 'true');

	await page.keyboard.press('Escape');

	await expect(detail(page)).toHaveCount(0);
	await expect(node(page, 'Criar o ponto')).toBeFocused();
});

test('should mark open calls without signal and announce it after 15 minutes of silence', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const log: Locator = page.getByRole('log');
	await expect(log.getByRole('paragraph')).toHaveCount(0);

	await page.clock.fastForward('16:00');

	await expect(counters(page)).toHaveText([
		'0 ativos',
		'8 chamadas',
		'198,1 mil tokens',
		'2 sem sinal',
	]);
	await expect(node(page, 'Revisar o envio do link')).toContainText('Sem sinal');
	await expect(log.getByRole('paragraph').filter({ hasText: 'está sem sinal' })).toHaveText([
		'alpha está sem sinal',
		'beta está sem sinal',
		'alpha está sem sinal',
	]);
	await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'sem sinal' })).toHaveCount(
		1,
	);
	await expectNoSeriousViolations(page);
});

for (const theme of ['light', 'dark'] as const) {
	test(`should turn the lights off when no session is active and the theme is ${theme}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await open(page);
		if (theme === 'dark') await useDarkTheme(page);

		await page.clock.fastForward('31:00');

		await expect(page.getByRole('heading', { level: 2, name: 'Luzes apagadas' })).toBeVisible();
		await expect(sessionSelect(page)).toHaveCount(0);
		await expect(page.getByText('Ver histórico')).toHaveCount(0);
		await expectNoSeriousViolations(page);

		await page.getByRole('link', { name: 'Trocar de projeto' }).click();

		await expect(
			page.getByRole('heading', { level: 1, name: 'Escolha um escritório' }),
		).toBeVisible();
	});
}

test('should go to Projects and focus the content when changing project by keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await page.clock.fastForward('31:00');
	await expect(page.getByRole('heading', { level: 2, name: 'Luzes apagadas' })).toBeVisible();
	const change: Locator = page.getByRole('link', { name: 'Trocar de projeto' });

	await change.focus();
	await expect(change).toBeFocused();
	await page.keyboard.press('Enter');

	await expect(
		page.getByRole('heading', { level: 1, name: 'Escolha um escritório' }),
	).toBeVisible();
	expect(hash(page)).toBe('#/');
	await expect(page.getByRole('main')).toBeFocused();
});
