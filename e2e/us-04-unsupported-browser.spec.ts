import { expect, expectNoSeriousViolations, test } from './support';
import type { BrowserContext, Locator, Page } from '@playwright/test';

const title: string = 'Este escritório só abre no Chrome ou no Edge';
const copyButton: string = 'Copiar endereço';

test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
	await page.addInitScript((): void => {
		Reflect.deleteProperty(window, 'showDirectoryPicker');
	});
});

test('US-04: sem showDirectoryPicker, explica que funciona em Chrome ou Edge no computador', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/');

	expect(await page.evaluate((): boolean => 'showDirectoryPicker' in window)).toBe(false);
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(page.getByRole('main')).toContainText('no Chrome e no Edge para computador');
	await expect(page.getByRole('main')).toContainText('Windows ou Linux');
	await expect(page.getByText('Navegador sem suporte')).toBeVisible();
	await expect(page).toHaveTitle('Navegador sem suporte · agent-vision');

	const illustration: Locator = page.getByRole('img', { name: /Escritório fechado/ });
	await expect(illustration).toBeVisible();
	await expect
		.poll((): Promise<number> =>
			illustration.evaluate((image: HTMLImageElement): number => image.naturalWidth),
		)
		.toBeGreaterThan(0);
});

test('US-04: o único controle é "Copiar endereço" e ele copia o endereço aberto', async ({
	page,
	context,
}: {
	page: Page;
	context: BrowserContext;
}): Promise<void> => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/#/p/abc/time');

	await expect(page.getByRole('button')).toHaveCount(1);
	await expect(page.getByRole('link')).toHaveCount(0);
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await expect(page.locator('button, a, input, select, textarea, [tabindex]')).toHaveCount(1);

	await page.getByRole('button', { name: copyButton }).click();

	await expect(page.getByRole('status')).toHaveText('Endereço copiado.');
	expect(await page.evaluate((): Promise<string> => navigator.clipboard.readText())).toBe(
		page.url(),
	);
});

test('US-04: o botão de copiar funciona só com o teclado, com foco visível', async ({
	page,
	context,
}: {
	page: Page;
	context: BrowserContext;
}): Promise<void> => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/');
	const button: Locator = page.getByRole('button', { name: copyButton });
	await expect(button).toBeVisible();

	for (const key of ['Enter', 'Space']) {
		await page.reload();
		await expect(button).toBeVisible();
		await page.evaluate((): Promise<void> => navigator.clipboard.writeText(''));
		await page.keyboard.press('Tab');
		await expect(button).toBeFocused();
		await expect(button).toHaveCSS('outline-style', 'solid');
		await expect(button).toHaveCSS('outline-width', '2px');

		await page.keyboard.press(key);

		await expect(page.getByRole('status')).toHaveText('Endereço copiado.');
		expect(await page.evaluate((): Promise<string> => navigator.clipboard.readText())).toBe(
			page.url(),
		);
	}
});

test('US-04: se a cópia é negada, o botão responde com a instrução manual', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.addInitScript((): void => {
		navigator.clipboard.writeText = (): Promise<void> =>
			Promise.reject(new DOMException('NotAllowedError'));
	});
	await page.goto('/');

	await page.getByRole('button', { name: copyButton }).click();

	await expect(page.getByRole('status')).toHaveText(
		'Não foi possível copiar. Copie o endereço da barra de endereços.',
	);
});

test('US-04: sem a API de área de transferência, nenhum botão é oferecido', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.addInitScript((): void => {
		Object.defineProperty(navigator, 'clipboard', { value: undefined });
	});
	await page.goto('/');

	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(page.getByRole('button')).toHaveCount(0);
});

for (const hash of [
	'#/',
	'#/p/abc/time',
	'#/p/abc/ao-vivo',
	'#/p/abc/historico',
	'#/p/abc/sessao/s1',
	'#/p/abc/resumo',
	'#/p/abc/monitoramento',
	'#/p/abc/time?apresentacao=1',
	'#/nao-existe',
]) {
	test(`US-04: sem suporte, ${hash} mostra a mesma tela explicativa`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.goto(`/${hash}`);

		await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
		await expect(page.getByRole('navigation')).toHaveCount(0);
		await expect(page.getByRole('button')).toHaveText([copyButton]);
	});
}

test('US-04: a tela explicativa abre no tema claro sem violação séria de acessibilidade', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await expect(page.getByRole('button', { name: /tema/ })).toHaveCount(0);
	await expectNoSeriousViolations(page);
});
