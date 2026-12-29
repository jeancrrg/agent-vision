import { readFileSync } from 'node:fs';
import type { APIResponse, Locator, Page, Response, Route } from '@playwright/test';
import { expect, expectNoSeriousViolations, test, type Observed } from './support';

const routes: readonly (readonly [string, string, string])[] = [
	['#/', 'Escolha um escritório', 'Projetos'],
	['#/p/abc/time', 'Time', 'Time'],
	['#/p/abc/ao-vivo', 'Ao vivo', 'Ao vivo'],
	['#/p/abc/historico', 'Página não encontrada', 'Página não encontrada'],
	['#/p/abc/sessao/s1', 'Página não encontrada', 'Página não encontrada'],
	['#/p/abc/resumo', 'Resumo do time', 'Resumo do time'],
	['#/p/abc/monitoramento', 'Monitoramento', 'Monitoramento'],
	['#/?apresentacao=1', 'Escolha um escritório', 'Projetos'],
	['#/p/abc/ao-vivo?apresentacao=1', 'Ao vivo', 'Ao vivo'],
	['#/nao-existe', 'Página não encontrada', 'Página não encontrada'],
];

const sections: readonly (readonly [string, string, string])[] = [
	['Ao vivo', 'ao-vivo', 'Ao vivo'],
	['Time', 'time', 'Time'],
	['Resumo', 'resumo', 'Resumo do time'],
];

const PROJECTS: string = 'Escolha um escritório';

const heading = (page: Page, name: string): Locator =>
	page.getByRole('heading', { level: 1, name });

async function tabTo(page: Page, target: Locator): Promise<void> {
	await page.keyboard.press('Tab');
	await expect(target).toBeFocused();
	await expect(target).toBeInViewport({ ratio: 1 });
	await expect(target).toHaveCSS('outline-style', 'solid');
	await expect(target).toHaveCSS('outline-width', '2px');
}

for (const theme of ['claro', 'escuro'] as const) {
	for (const [hash, title, documentTitle] of routes) {
		test(`should open ${hash} without serious accessibility violations when the theme is ${theme === 'claro' ? 'light' : 'dark'}`, async ({
			page,
		}: {
			page: Page;
		}): Promise<void> => {
			await page.goto(`/${hash}`);
			await expect(heading(page, title)).toBeVisible();
			if (theme === 'escuro') {
				const lightBackground: string = await page
					.locator('body')
					.evaluate(
						(body: HTMLElement): string => getComputedStyle(body).backgroundColor,
					);
				await page.getByRole('button', { name: 'Usar tema escuro' }).click();
				await page.mouse.move(0, 700);
				await expect(page.locator('body')).not.toHaveCSS(
					'background-color',
					lightBackground,
				);
			}
			await expect(page.locator('html')).toHaveAttribute(
				'data-theme',
				theme === 'claro' ? 'light' : 'dark',
			);
			await expect(page).toHaveTitle(`${documentTitle} · agent-vision`);

			await expectNoSeriousViolations(page);
		});
	}
}

test('should reach every shell control with visible focus when pressing Tab', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/abc/time');
	await expect(heading(page, 'Time')).toBeVisible();
	const nav: Locator = page.getByRole('navigation', { name: 'Seções' });

	await tabTo(page, page.getByRole('button', { name: 'Pular para o conteúdo' }));
	await tabTo(page, page.getByRole('link', { name: 'agent-vision' }));
	for (const [label] of sections) {
		await tabTo(page, nav.getByRole('link', { name: label, exact: true }));
	}
	await tabTo(page, page.getByRole('button', { name: 'Usar tema escuro' }));
});

test('should focus the content without changing the route when the skip link is activated by keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/abc/time');
	await expect(heading(page, 'Time')).toBeVisible();
	const skip: Locator = page.getByRole('button', { name: 'Pular para o conteúdo' });
	await expect(skip).not.toBeInViewport();

	await tabTo(page, skip);
	await page.keyboard.press('Enter');

	await expect(page.getByRole('main')).toBeFocused();
	expect(new URL(page.url()).hash).toBe('#/p/abc/time');
});

test('should open and mark each section and focus its content when activated by keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/abc/time');
	await expect(heading(page, 'Time')).toBeVisible();
	const nav: Locator = page.getByRole('navigation', { name: 'Seções' });

	for (const [label, path, title] of sections) {
		const link: Locator = nav.getByRole('link', { name: label, exact: true });
		await link.focus();
		await page.keyboard.press('Enter');

		await expect(heading(page, title)).toBeVisible();
		expect(new URL(page.url()).hash).toBe(`#/p/abc/${path}`);
		await expect(link).toHaveAttribute('aria-current', 'page');
		await expect(nav.locator('[aria-current]')).toHaveCount(1);
		if (path !== 'time') await expect(page.getByRole('main')).toBeFocused();
	}
});

test('should toggle the theme when the theme button is activated with Enter and Space', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/');
	await expect(heading(page, PROJECTS)).toBeVisible();
	const html: Locator = page.locator('html');

	await expect(html).toHaveAttribute('data-theme', 'light');

	await page.getByRole('button', { name: 'Usar tema escuro' }).focus();
	await page.keyboard.press('Enter');
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeFocused();

	await page.keyboard.press('Space');
	await expect(html).toHaveAttribute('data-theme', 'light');
	await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toBeFocused();
});

test('should go to Projects and focus the content when the brand is activated by keyboard', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/abc/time');
	await expect(heading(page, 'Time')).toBeVisible();

	await page.getByRole('link', { name: 'agent-vision' }).focus();
	await page.keyboard.press('Enter');

	await expect(heading(page, PROJECTS)).toBeVisible();
	expect(new URL(page.url()).hash).toBe('#/');
	await expect(page.getByRole('navigation', { name: 'Seções' })).toHaveCount(0);
	await expect(page.getByRole('main')).toBeFocused();
});

test('should return to Projects when the back link is activated by keyboard on an unknown route', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/nao-existe');
	await expect(heading(page, 'Página não encontrada')).toBeVisible();

	await page.getByRole('link', { name: 'Voltar para Projetos' }).focus();
	await page.keyboard.press('Enter');

	await expect(heading(page, PROJECTS)).toBeVisible();
	await expect(page.getByRole('main')).toBeFocused();
});

for (const address of ['/#/p/abc/monitoramento', '/?demo=1#/p/demo/monitoramento']) {
	test(`should show the three sections with none marked when ${address} is opened`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.goto(address);
		await expect(heading(page, 'Monitoramento')).toBeVisible();
		const nav: Locator = page.getByRole('navigation', { name: 'Seções' });

		await expect(nav.getByRole('link')).toHaveText(['Ao vivo', 'Time', 'Resumo']);
		await expect(nav.locator('[aria-current]')).toHaveCount(0);
	});
}

for (const hash of ['#/p/abc/historico', '#/p/abc/sessao/s1']) {
	test(`should show no sections and lead back to Projects when the removed route ${hash} is opened`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.goto(`/${hash}`);
		await expect(heading(page, 'Página não encontrada')).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Seções' })).toHaveCount(0);

		await page.getByRole('link', { name: 'Voltar para Projetos' }).click();

		await expect(heading(page, PROJECTS)).toBeVisible();
		expect(new URL(page.url()).hash).toBe('#/');
	});
}

test('should make no external request and no CSP violation when browsing the app', async ({
	page,
	baseURL,
}: {
	page: Page;
	baseURL: string | undefined;
}): Promise<void> => {
	const requested: string[] = [];
	page.on('request', (request: { url(): string }): void => {
		requested.push(request.url());
	});
	await page.addInitScript((): void => {
		const violations: string[] = [];
		Object.assign(window, { cspViolations: violations });
		document.addEventListener(
			'securitypolicyviolation',
			(event: SecurityPolicyViolationEvent): void => {
				violations.push(`${event.violatedDirective} ${event.blockedURI}`);
			},
		);
	});

	await page.goto('/');
	for (const [hash, title] of routes) {
		await page.goto(`/${hash}`);
		await expect(heading(page, title)).toBeVisible();
	}
	await page.getByRole('button', { name: 'Usar tema escuro' }).click();
	await page.evaluate((): Promise<FontFaceSet> => document.fonts.ready);
	await page.waitForLoadState('networkidle');

	expect(
		await page.evaluate((): string[] => Reflect.get(window, 'cspViolations') as string[]),
	).toEqual([]);
	expect(requested.length).toBeGreaterThan(1);
	expect(requested.filter((url: string): boolean => !url.startsWith(`${baseURL}/`))).toEqual(
		requested.filter((url: string): boolean => url.startsWith('data:')),
	);
});

interface VercelHeader {
	key: string;
	value: string;
}

interface VercelRule {
	source: string;
	headers: VercelHeader[];
}

interface VercelConfig {
	headers: VercelRule[];
}

const vercel: VercelConfig = JSON.parse(
	readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;
const headerPolicy: string | undefined = vercel.headers
	.find((rule: VercelRule): boolean => rule.source === '/(.*)')
	?.headers.find(
		(header: VercelHeader): boolean => header.key === 'Content-Security-Policy',
	)?.value;

const required: string[] = [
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

const directives = (policy: string): string[] =>
	policy.split(';').map((directive: string): string => directive.trim());

test('should deliver the CSP in the preview header and in the build <meta> tag', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	const response: Response | null = await page.goto('/');
	const header: string = response?.headers()['content-security-policy'] ?? '';
	expect(header).toBe(headerPolicy);
	expect(directives(header)).toEqual([...required, "frame-ancestors 'none'"]);

	const meta: Locator = page.locator('meta[http-equiv="Content-Security-Policy"]');
	await expect(meta).toHaveCount(1);
	expect(directives((await meta.getAttribute('content')) ?? '')).toEqual(required);
	expect(
		await meta.evaluate(
			(element: Element): boolean => element === document.head.firstElementChild,
		),
	).toBe(true);
});

test('should block network access when only the <meta> CSP is present', async ({
	page,
	observed,
}: {
	page: Page;
	observed: Observed;
}): Promise<void> => {
	await page.route('**/*', async (route: Route): Promise<void> => {
		const response: APIResponse = await route.fetch();
		const headers: Record<string, string> = response.headers();
		delete headers['content-security-policy'];
		await route.fulfill({ response, headers });
	});
	const response: Response | null = await page.goto('/');
	expect(response?.headers()['content-security-policy']).toBeUndefined();
	await expect(heading(page, PROJECTS)).toBeVisible();

	const violation: string = await page.evaluate(
		(): Promise<string> =>
			new Promise<string>((resolve: (value: string) => void): void => {
				document.addEventListener(
					'securitypolicyviolation',
					(event: SecurityPolicyViolationEvent): void => {
						resolve(event.violatedDirective);
					},
				);
				void fetch('/').catch((): undefined => undefined);
			}),
	);

	expect(violation).toBe('connect-src');
	expect(observed.errors.length).toBeGreaterThan(0);
	expect(
		observed.errors.every((message: string): boolean =>
			message.includes('Content Security Policy'),
		),
	).toBe(true);
	observed.errors.length = 0;
});
