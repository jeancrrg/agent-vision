import type { BrowserContext, Locator, Page, Route } from '@playwright/test';
import { agentLook } from '../src/domain/agent-look';
import { dark, light } from '../src/ui/tokens/tokens';
import {
	addProject,
	choose,
	forceQuery,
	openOffice,
	replaceDirectoryPicker,
	seed,
} from './projects-harness';
import { expect, expectNoSeriousViolations, test, type Observed } from './support';

type Theme = 'light' | 'dark';

const themes: readonly Theme[] = ['light', 'dark'];
const palette: Readonly<Record<Theme, typeof light | typeof dark>> = { light, dark };

const viewports: readonly { width: number; height: number }[] = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 800 },
];

const LIVE: string = '/?demo=1#/p/demo/ao-vivo';

function rgb(hex: string): string {
	const channels: number[] = [1, 3, 5].map((i: number): number =>
		parseInt(hex.slice(i, i + 2), 16),
	);
	return `rgb(${channels.join(', ')})`;
}

async function applyTheme(page: Page, theme: Theme): Promise<void> {
	if (theme === 'dark') {
		await page.getByRole('button', { name: 'Usar tema escuro' }).click();
		await page.mouse.move(0, 700);
	}
	await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
	await expect(page.locator('body')).toHaveCSS('background-color', rgb(palette[theme].bg));
}

for (const { width, height } of viewports) {
	for (const theme of themes) {
		test(`should color avatars and scene labels from the tokens at ${width}x${height} when the theme is ${theme}`, async ({
			page,
		}: {
			page: Page;
		}): Promise<void> => {
			await page.setViewportSize({ width, height });
			await page.goto(LIVE);
			await applyTheme(page, theme);

			const office: Locator = page.getByRole('region', { name: 'Escritório', exact: true });
			const orchestrator: Locator = office.getByText('Orquestrador', { exact: true });
			await expect(orchestrator).toHaveCSS('color', rgb(dark.orchestrator));
			await expect(orchestrator).toHaveCSS('background-color', 'rgba(13, 20, 36, 0.86)');

			const bases: Record<string, string> = dark;
			for (const name of ['alpha', 'beta', 'gamma']) {
				const label: Locator = office.getByText(name, { exact: true });
				await expect(label).toHaveCSS(
					'color',
					rgb(bases[`a${agentLook(name).color}`] ?? ''),
				);
				await expect(label).toHaveCSS('background-color', 'rgba(13, 20, 36, 0.86)');
			}

			const avatars: { slot: string; off: boolean; base: string; fills: string[] }[] =
				await page
					.locator('svg[data-agent-color]')
					.evaluateAll(
						(
							elements: Element[],
						): { slot: string; off: boolean; base: string; fills: string[] }[] =>
							elements.map(
								(
									element: Element,
								): {
									slot: string;
									off: boolean;
									base: string;
									fills: string[];
								} => ({
									slot: element.getAttribute('data-agent-color') ?? '',
									off:
										(element as SVGElement).style.getPropertyValue(
											'--sprite-base',
										) === 'var(--robot-metal)',
									base: getComputedStyle(element)
										.getPropertyValue('--sprite-base')
										.trim(),
									fills: Array.from(
										element.querySelectorAll('path'),
										(path: SVGPathElement): string =>
											getComputedStyle(path).fill,
									),
								}),
							),
					);
			expect(avatars.filter(({ off }: { off: boolean }): boolean => !off)).not.toEqual([]);
			for (const { slot, off, base, fills } of avatars) {
				const expected: string | undefined = off
					? dark['robot-metal']
					: slot === 'gold'
						? dark.orchestrator
						: bases[`a${slot}`];
				expect(base.toLowerCase()).toBe(expected?.toLowerCase());
				expect(fills.length).toBeGreaterThan(5);
				expect(fills).toContain(rgb(dark['robot-visor']));
				expect(fills).toContain(rgb(dark['robot-mouth']));
				expect(fills).toContain(rgb(dark['robot-neck']));
				expect(fills).toContain(rgb(dark['robot-waist']));
				expect(fills).toContain(rgb(base));
				expect(fills).not.toContain('rgb(0, 0, 0)');
			}
		});
	}
}

for (const theme of themes) {
	test(`should paint the office canvas with token colors when the theme is ${theme}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.addInitScript((): void => {
			const painted: string[] = [];
			Object.assign(window, { painted });
			const prototype: CanvasRenderingContext2D = CanvasRenderingContext2D.prototype;
			const descriptor: PropertyDescriptor = Object.getOwnPropertyDescriptor(
				prototype,
				'fillStyle',
			)!;
			Object.defineProperty(prototype, 'fillStyle', {
				...descriptor,
				set(this: CanvasRenderingContext2D, value: string): void {
					painted.push(/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : value);
					descriptor.set!.call(this, value);
				},
			});
		});
		await page.goto(LIVE);

		const painted = (): Promise<string[]> =>
			page.evaluate((): string[] => Reflect.get(window, 'painted') as string[]);
		await expect.poll(painted).toContain(dark['scene-wall'].toLowerCase());
		for (const part of [
			'robot-visor',
			'robot-mouth',
			'robot-neck',
			'robot-metal',
			'robot-waist',
		] as const) {
			await expect.poll(painted).toContain(dark[part].toLowerCase());
		}
		await expect.poll(painted).toContain('#f2b83d');

		await applyTheme(page, theme === 'light' ? 'dark' : 'light');
		await page.evaluate((): void => {
			(Reflect.get(window, 'painted') as string[]).length = 0;
		});
		if (theme === 'light') {
			await page.getByRole('button', { name: 'Usar tema claro' }).click();
		} else {
			await page.getByRole('button', { name: 'Usar tema escuro' }).click();
		}
		await page.mouse.move(0, 700);
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

		await expect.poll(painted).toContain(palette[theme]['scene-shade']);
		const colors: string[] = await painted();
		expect(colors).not.toContain('');
		expect(colors).not.toContain(palette[theme === 'light' ? 'dark' : 'light']['scene-shade']);
	});

	test(`should show a visible focus ring on the main content when the skip link is activated by keyboard and the theme is ${theme}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.goto('/#/p/abc/time');
		await applyTheme(page, theme);

		const skip: Locator = page.getByRole('button', { name: 'Pular para o conteúdo' });
		await skip.focus();
		await page.keyboard.press('Enter');

		const main: Locator = page.getByRole('main');
		await expect(main).toBeFocused();
		await expect(main).toHaveCSS('outline-style', 'solid');
		await expect(main).toHaveCSS('outline-width', '2px');
		await expect(main).toHaveCSS('outline-color', rgb(palette[theme].focus));
	});
}

test('should not draw a focus ring on the main content when navigation is done with the mouse', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.goto('/#/p/abc/time');
	await page
		.getByRole('navigation', { name: 'Seções' })
		.getByRole('link', { name: 'Resumo', exact: true })
		.click();

	const main: Locator = page.getByRole('main');
	await expect(main).toBeFocused();
	await expect(main).toHaveCSS('outline-style', 'none');
});

for (const theme of themes) {
	test.describe(`project dialogs and gate in the ${theme} theme`, (): void => {
		test.beforeEach(
			async ({ context, page }: { context: BrowserContext; page: Page }): Promise<void> => {
				await replaceDirectoryPicker(context);
				await page.goto('/');
				await applyTheme(page, theme);
				await seed(page, { 'loja/.claude/agents/revisor.md': 'agente sintético' });
			},
		);

		test(`should dim the page with the backdrop token when a dialog is open and the theme is ${theme}`, async ({
			page,
		}: {
			page: Page;
		}): Promise<void> => {
			await choose(page, 'loja/.claude');
			await openOffice(page).click();
			const dialog: Locator = page.getByRole('dialog', { name: 'Adicionar projeto' });
			await expect(dialog).toBeVisible();

			expect(
				await dialog.evaluate(
					(element: Element): string =>
						getComputedStyle(element, '::backdrop').backgroundColor,
				),
			).toBe(theme === 'light' ? 'rgba(15, 23, 40, 0.4)' : 'rgba(0, 0, 0, 0.6)');
			await expectNoSeriousViolations(page);
		});

		for (const input of ['keyboard', 'mouse'] as const) {
			test(`should ${input === 'keyboard' ? 'show a' : 'draw no'} focus ring on the project gate when access is restored by ${input} and the theme is ${theme}`, async ({
				page,
			}: {
				page: Page;
			}): Promise<void> => {
				await addProject(page, 'loja/.claude', 'loja');
				await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
				await expect(page.getByText('Projeto loja.')).toBeVisible();
				await forceQuery(page, 'prompt');
				await page.getByRole('link', { name: 'agent-vision' }).click();
				await expect(openOffice(page)).toBeVisible();
				await page.goBack();

				const authorize: Locator = page.getByRole('button', { name: 'Reautorizar' });
				await expect(authorize).toBeVisible();
				if (input === 'keyboard') {
					await authorize.focus();
					await page.keyboard.press('Enter');
				} else {
					await authorize.click();
				}

				const gate: Locator = page.locator('main > div[tabindex="-1"]');
				await expect(page.getByText('Projeto loja.')).toBeVisible();
				await expect(gate).toBeFocused();
				if (input === 'keyboard') {
					await expect(gate).toHaveCSS('outline-style', 'solid');
					await expect(gate).toHaveCSS('outline-width', '2px');
					await expect(gate).toHaveCSS('outline-color', rgb(palette[theme].focus));
				} else {
					await expect(gate).toHaveCSS('outline-style', 'none');
				}
			});
		}
	});
}

test('should fail with the message from the texts module when the root element is missing', async ({
	page,
	observed,
}: {
	page: Page;
	observed: Observed;
}): Promise<void> => {
	await page.route(
		(url: URL): boolean => url.pathname === '/',
		async (route: Route): Promise<void> => {
			const response: Awaited<ReturnType<Route['fetch']>> = await route.fetch();
			const body: string = (await response.text()).replace('id="root"', 'id="other"');
			await route.fulfill({ response, body });
		},
	);
	await page.goto('/');

	await expect.poll((): string[] => observed.errors).toContain('Elemento #root não encontrado');
	observed.errors.length = 0;
});
