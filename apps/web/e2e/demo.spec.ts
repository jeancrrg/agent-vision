import { expect, test } from '@playwright/test';

test('US-04: o app abre com pasta em memória no modo demonstração', async ({ page }) => {
  await page.goto('/?demo=1');

  const project = page.getByRole('article', { name: 'projeto-demo' });
  await expect(project).toContainText('Demonstração');
  await expect(project).toContainText('3 agentes encontrados');
});

test('US-04: sem ?demo=1 não aparece projeto de demonstração', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Projetos' })).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});
