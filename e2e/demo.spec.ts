import { expect, test, type Locator, type Page } from '@playwright/test';

test('should open with an in-memory folder when in demo mode', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/?demo=1');

	const project: Locator = page.getByRole('article', { name: 'projeto-demo' });
	await expect(project).toContainText('Demonstração');
	await expect(project).toContainText('3 agentes');
});

test('should show no demo project when ?demo=1 is absent', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/');

	await expect(
		page.getByRole('heading', { level: 1, name: 'Escolha um escritório' }),
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Abrir escritório' })).toBeVisible();
	await expect(page.getByRole('article')).toHaveCount(0);
});
