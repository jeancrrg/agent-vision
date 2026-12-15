import type { Locator, Page } from '@playwright/test';
import { expect, expectNoSeriousViolations, test } from './support';

const LIVE: string = '/?demo=1#/p/demo/ao-vivo';

const viewports: readonly { width: number; height: number }[] = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 800 },
];

const tree = (page: Page): Locator => page.getByRole('group', { name: 'Árvore de chamadas' });
const sequence = (page: Page): Locator =>
	page.getByRole('region', { name: 'Sequência de chamadas' });
const team = (page: Page): Locator => page.getByRole('region', { name: 'Time', exact: true });
const summary = (page: Page): Locator => page.getByRole('region', { name: 'Resumo ao vivo' });
const counters = (page: Page): Locator => summary(page).getByRole('listitem');
const sessionSelect = (page: Page): Locator => page.getByRole('combobox', { name: 'Sessão' });
const detail = (page: Page): Locator => page.getByRole('region', { name: 'Detalhes de beta' });
const node = (page: Page, description: string): Locator =>
	tree(page).getByRole('button').filter({ hasText: description });
const sequenceCall = (page: Page, description: string): Locator =>
	sequence(page).getByRole('button').filter({ hasText: description });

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

for (const { width, height } of viewports) {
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
			await expect(detail(page)).toBeFocused();
			await expectNoHorizontalScroll(page);
			await expectNoSeriousViolations(page);

			await showTab(page, 'Sequência');
			await expect(sequence(page)).toBeVisible();
			await expectNoSeriousViolations(page);

			await sessionSelect(page).selectOption({ index: 1 });
			await expect(counters(page).first()).toContainText('0 chamadas ativas');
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

	await expect(summary(page)).toContainText('projeto-demo');
	await expect(counters(page)).toHaveText([
		'3 chamadas ativas',
		'8 chamadas',
		'198,1 mil tokens',
		'1 sem sinal',
	]);
	await expect(team(page).getByRole('heading', { level: 3 })).toHaveText([
		'Ativos · 2',
		'Aguardando · 1',
		'Nunca chamados · 1',
	]);
	await expect(team(page).getByRole('listitem').filter({ hasText: 'gamma' })).toContainText(
		'Não chamado nesta sessão',
	);
	await expect(
		team(page).getByRole('listitem').filter({ hasText: 'Orquestrador' }),
	).toContainText('Esperando 3 chamadas');
	await expect(team(page).getByRole('listitem').filter({ hasText: 'beta' })).toContainText(
		'Sem sinal',
	);

	const root: Locator = tree(page).getByRole('listitem').first();
	await expect(root).toContainText('Orquestrador');
	await expect(tree(page).getByRole('button')).toHaveCount(8);
	const parent: Locator = tree(page)
		.getByRole('listitem')
		.filter({ hasText: 'Ajustar a validação do token' })
		.last();
	await expect(parent).toContainText('Conferir os casos de expiração');
	await expect(tree(page)).not.toContainText('Chamador desconhecido');
});

test('should count the running time and keep finished durations when time passes', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	const running: Locator = node(page, 'Revisar o envio do link');
	const finished: Locator = node(page, 'Mapear o fluxo de entrada atual');
	await expect(running).toContainText(/Ativo · 03:1\d/);
	await expect(finished).toContainText('Concluído · 1m48s');
	await expect(finished).toContainText('38,6 mil tokens');
	await expect(node(page, 'Levantar os pontos de validação')).toContainText(
		'tokens indisponíveis',
	);

	await page.clock.fastForward('01:00');

	await expect(running).toContainText(/Ativo · 04:1\d/);
	await expect(finished).toContainText('Concluído · 1m48s');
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
		/^1alpha.*Mapear o fluxo/,
		/^2beta.*Montar a tela/,
		/^3alpha.*Levantar os pontos.*2ª chamada/,
		/^4beta.*Criar o ponto.*2ª chamada/,
		/^5alpha.*Revisar o envio.*3ª chamada/,
		/^6beta.*Ajustar a validação.*3ª chamada/,
		/^7alpha.*Conferir os casos.*Chamado por beta.*4ª chamada.*aninhada/,
		/^8alpha.*Resumir o resultado.*5ª chamada/,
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
		'0 chamadas ativas',
		'2 chamadas',
		'21,9 mil tokens',
		'1 sem sinal',
	]);
	await expect(node(page, 'Escrever o guia de uso')).toContainText('Concluído · 4m00s');
	await expect(node(page, 'Atualizar os exemplos do guia')).toContainText('Sem sinal');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('button')).toHaveCount(2);
	expect(new URL(page.url()).hash).toBe('#/p/demo/ao-vivo?sessao=demo-2');

	await page.reload();

	await expect(sessionSelect(page)).toHaveValue('demo-2');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('button')).toHaveCount(2);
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

	await expect(detail(page)).toBeFocused();
	await expect(detail(page)).toBeInViewport();
	await expect(detail(page)).toContainText('Chamado por Orquestrador');
	await expect(detail(page)).toContainText('Tokens de entrada8,2 mil');
	await expect(detail(page)).toContainText('Total61,7 mil');
	await expect(opener).toHaveAttribute('aria-pressed', 'true');
	expect(new URL(page.url()).hash).toBe('#/p/demo/ao-vivo?chamada=a4');

	await page.keyboard.press('Escape');

	await expect(detail(page)).toHaveCount(0);
	await expect(opener).toBeFocused();
	expect(new URL(page.url()).hash).toBe('#/p/demo/ao-vivo');

	await showTab(page, 'Árvore');
	await node(page, 'Criar o ponto').focus();
	await page.keyboard.press('Enter');
	await expect(node(page, 'Criar o ponto')).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Fechar detalhes' })).toBeFocused();
	await page.keyboard.press('Enter');

	await expect(detail(page)).toHaveCount(0);
	await expect(node(page, 'Criar o ponto')).toBeFocused();
});

test('should open the call details when the address names the call', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto(`${LIVE}?chamada=a4`);

	await expect(detail(page)).toContainText('Criar o ponto de acesso por link');
	await expect(node(page, 'Criar o ponto')).toHaveAttribute('aria-pressed', 'true');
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
		'0 chamadas ativas',
		'8 chamadas',
		'198,1 mil tokens',
		'4 sem sinal',
	]);
	await expect(node(page, 'Revisar o envio do link')).toContainText('Sem sinal');
	await expect(log.getByRole('paragraph').filter({ hasText: 'está sem sinal' })).toHaveText([
		'alpha está sem sinal',
		'beta está sem sinal',
		'alpha está sem sinal',
	]);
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
		await expectNoSeriousViolations(page);

		await page.getByRole('link', { name: 'Ver histórico' }).click();

		await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
	});
}
