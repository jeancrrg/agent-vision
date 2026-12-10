import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { expect, expectNoSeriousViolations, test } from './support';

/** Arquitetura §4.5, mais a rota inexistente. */
const routes = [
  ['#/', 'Projetos'],
  ['#/p/abc/time', 'Time'],
  ['#/p/abc/ao-vivo', 'Ao vivo'],
  ['#/p/abc/historico', 'Histórico'],
  ['#/p/abc/sessao/s1', 'Sessão'],
  ['#/p/abc/resumo', 'Resumo do time'],
  ['#/p/abc/monitoramento', 'Monitoramento'],
  ['#/?apresentacao=1', 'Projetos'],
  ['#/p/abc/ao-vivo?apresentacao=1', 'Ao vivo'],
  ['#/nao-existe', 'Página não encontrada'],
] as const;

const sections = [
  ['Ao vivo', 'ao-vivo', 'Ao vivo'],
  ['Time', 'time', 'Time'],
  ['Histórico', 'historico', 'Histórico'],
  ['Resumo', 'resumo', 'Resumo do time'],
  ['Monitoramento', 'monitoramento', 'Monitoramento'],
] as const;

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

async function tabTo(page: Page, target: Locator) {
  await page.keyboard.press('Tab');
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport({ ratio: 1 });
  await expect(target).toHaveCSS('outline-style', 'solid');
  await expect(target).toHaveCSS('outline-width', '2px');
}

// o claro é o padrão; o escuro só existe depois de acionar a alternância
for (const theme of ['claro', 'escuro'] as const) {
  for (const [hash, title] of routes) {
    test(`US-04: ${hash} no tema ${theme} abre sem violação séria de acessibilidade`, async ({
      page,
    }) => {
      await page.goto(`/${hash}`);
      await expect(heading(page, title)).toBeVisible();
      if (theme === 'escuro') {
        const lightBackground = await page
          .locator('body')
          .evaluate((body) => getComputedStyle(body).backgroundColor);
        await page.getByRole('button', { name: 'Usar tema escuro' }).click();
        await page.mouse.move(0, 700);
        await expect(page.locator('body')).not.toHaveCSS('background-color', lightBackground);
      }
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        theme === 'claro' ? 'light' : 'dark',
      );
      await expect(page).toHaveTitle(`${title} · agent-vision`);

      await expectNoSeriousViolations(page);
    });
  }
}

test('US-04: a ordem de Tab percorre todos os controles do shell, com foco visível', async ({
  page,
}) => {
  await page.goto('/#/p/abc/time');
  await expect(heading(page, 'Time')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Seções' });

  await tabTo(page, page.getByRole('button', { name: 'Pular para o conteúdo' }));
  await tabTo(page, page.getByRole('link', { name: 'agent-vision' }));
  for (const [label] of sections) {
    await tabTo(page, nav.getByRole('link', { name: label, exact: true }));
  }
  await tabTo(page, page.getByRole('button', { name: 'Usar tema escuro' }));
});

test('US-04: pelo teclado, o link de pular leva o foco ao conteúdo sem mudar a rota', async ({
  page,
}) => {
  await page.goto('/#/p/abc/time');
  await expect(heading(page, 'Time')).toBeVisible();
  const skip = page.getByRole('button', { name: 'Pular para o conteúdo' });
  await expect(skip).not.toBeInViewport();

  await tabTo(page, skip);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('main')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('#/p/abc/time');
});

test('US-04: pelo teclado, cada seção abre, fica marcada e recebe o foco no conteúdo', async ({
  page,
}) => {
  await page.goto('/#/p/abc/time');
  await expect(heading(page, 'Time')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Seções' });

  for (const [label, path, title] of sections) {
    const link = nav.getByRole('link', { name: label, exact: true });
    await link.focus();
    await page.keyboard.press('Enter');

    await expect(heading(page, title)).toBeVisible();
    expect(new URL(page.url()).hash).toBe(`#/p/abc/${path}`);
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
    // a primeira volta fica na própria rota, sem troca de tela
    if (path !== 'time') await expect(page.getByRole('main')).toBeFocused();
  }
});

test('US-04: pelo teclado, o botão de tema alterna com Enter e com Espaço', async ({ page }) => {
  await page.goto('/');
  await expect(heading(page, 'Projetos')).toBeVisible();
  const html = page.locator('html');

  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Usar tema escuro' }).focus();
  await page.keyboard.press('Enter');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeFocused();

  await page.keyboard.press('Space');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toBeFocused();
});

test('US-04: pelo teclado, a marca leva a Projetos e o foco vai para o conteúdo', async ({
  page,
}) => {
  await page.goto('/#/p/abc/time');
  await expect(heading(page, 'Time')).toBeVisible();

  await page.getByRole('link', { name: 'agent-vision' }).focus();
  await page.keyboard.press('Enter');

  await expect(heading(page, 'Projetos')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/');
  await expect(page.getByRole('navigation', { name: 'Seções' })).toHaveCount(0);
  await expect(page.getByRole('main')).toBeFocused();
});

test('US-04: pelo teclado, "Voltar para Projetos" funciona na rota inexistente', async ({
  page,
}) => {
  await page.goto('/#/nao-existe');
  await expect(heading(page, 'Página não encontrada')).toBeVisible();

  await page.getByRole('link', { name: 'Voltar para Projetos' }).focus();
  await page.keyboard.press('Enter');

  await expect(heading(page, 'Projetos')).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
});

test('US-04: percorrer o app não faz requisição externa nem viola a CSP', async ({
  page,
  baseURL,
}) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { cspViolations: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });

  await page.goto('/');
  for (const [hash, title] of routes) {
    // troca só o hash: mesma página, para acumular as violações
    await page.goto(`/${hash}`);
    await expect(heading(page, title)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Usar tema escuro' }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');

  expect(await page.evaluate(() => Reflect.get(window, 'cspViolations') as string[])).toEqual([]);
  expect(requested.length).toBeGreaterThan(1);
  expect(requested.filter((url) => !url.startsWith(`${baseURL}/`))).toEqual(
    requested.filter((url) => url.startsWith('data:')),
  );
});

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

const vercel = JSON.parse(
  readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;
const headerPolicy = vercel.headers
  .find((rule) => rule.source === '/(.*)')
  ?.headers.find((header) => header.key === 'Content-Security-Policy')?.value;

/** Diretivas exigidas pela arquitetura §7. */
const required = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
];

const directives = (policy: string) => policy.split(';').map((directive) => directive.trim());

test('US-04: a CSP vem no cabeçalho do preview e no <meta> do build', async ({ page }) => {
  const response = await page.goto('/');
  const header = response?.headers()['content-security-policy'] ?? '';
  expect(header).toBe(headerPolicy);
  expect(directives(header)).toEqual([...required, "frame-ancestors 'none'"]);

  const meta = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(meta).toHaveCount(1);
  expect(directives((await meta.getAttribute('content')) ?? '')).toEqual(required);
  // antes de qualquer recurso, senão ele escaparia da política
  expect(await meta.evaluate((element) => element === document.head.firstElementChild)).toBe(true);
});

test('US-04: só com o <meta>, sem o cabeçalho, o navegador já bloqueia a rede', async ({
  page,
  observed,
}) => {
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    delete headers['content-security-policy'];
    await route.fulfill({ response, headers });
  });
  const response = await page.goto('/');
  expect(response?.headers()['content-security-policy']).toBeUndefined();
  await expect(heading(page, 'Projetos')).toBeVisible();

  const violation = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (event) => {
          resolve(event.violatedDirective);
        });
        void fetch('/').catch(() => undefined);
      }),
  );

  expect(violation).toBe('connect-src');
  // o único erro esperado é o do bloqueio provocado acima
  expect(observed.errors.length).toBeGreaterThan(0);
  expect(observed.errors.every((message) => message.includes('Content Security Policy'))).toBe(
    true,
  );
  observed.errors.length = 0;
});
