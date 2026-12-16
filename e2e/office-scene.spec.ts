import type { Locator, Page } from '@playwright/test';
import { expect, expectNoSeriousViolations, test } from './support';

const LIVE: string = '/?demo=1#/p/demo/ao-vivo';
const STATES: readonly string[] = ['ativo', 'concluído', 'sem sinal', 'nunca'];

type Theme = 'light' | 'dark';

const viewports: readonly { width: number; height: number }[] = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 800 },
];

const office = (page: Page): Locator =>
	page.getByRole('region', { name: 'Escritório', exact: true });
const label = (page: Page, name: string): Locator =>
	office(page).getByText(name, { exact: true }).locator('..');

async function open(page: Page): Promise<void> {
	await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
	await page.goto(LIVE);
	await expect(office(page)).toBeVisible();
}

async function applyTheme(page: Page, theme: Theme): Promise<void> {
	if (theme === 'dark') {
		await page.getByRole('button', { name: 'Usar tema escuro' }).click();
		await page.mouse.move(0, 700);
	}
	await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function expectStates(page: Page, name: string, expected: readonly string[]): Promise<void> {
	const tags: Locator = label(page, name)
		.locator('span')
		.filter({ has: page.locator('svg') });
	await expect(tags).toHaveText([...expected]);
	await expect(tags.locator('svg')).toHaveCount(expected.length);
	for (const absent of STATES.filter((state: string): boolean => !expected.includes(state))) {
		await expect(label(page, name)).not.toContainText(absent);
	}
}

for (const { width, height } of viewports) {
	for (const theme of ['light', 'dark'] as const) {
		test(`should show the office with every robot labelled and no serious violations at ${width}x${height} when the theme is ${theme}`, async ({
			page,
		}: {
			page: Page;
		}): Promise<void> => {
			await page.setViewportSize({ width, height });
			await open(page);
			await applyTheme(page, theme);

			await expect(office(page).getByText('Orquestrador', { exact: true })).toBeVisible();
			await expectStates(page, 'alpha', ['ativo']);
			await expectStates(page, 'beta', ['ativo', 'sem sinal']);
			await expectStates(page, 'gamma', ['nunca']);
			await expectNoSeriousViolations(page);
		});
	}

	test(`should render the map at an approved scale at ${width}x${height}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.setViewportSize({ width, height });
		await open(page);

		await expect
			.poll(async (): Promise<boolean> =>
				office(page).evaluate((section: HTMLElement): boolean => {
					const canvas: HTMLCanvasElement | null = section.querySelector('canvas');
					if (!canvas) return false;
					const rect: DOMRect = canvas.getBoundingClientRect();
					const scale: number =
						[2, 1.5, 1.25].find(
							(value: number): boolean =>
								550 * value <= section.clientWidth &&
								350 * value <= section.clientHeight,
						) ?? 1;
					return (
						Math.abs(rect.width - 550 * scale) < 0.1 &&
						Math.abs(rect.height - 350 * scale) < 0.1
					);
				}),
			)
			.toBe(true);
	});

	test(`should keep the labels inside the map, legible and apart at ${width}x${height}`, async ({
		page,
	}: {
		page: Page;
	}): Promise<void> => {
		await page.setViewportSize({ width, height });
		await open(page);
		await expectStates(page, 'beta', ['ativo', 'sem sinal']);

		const problems: string[] = await office(page).evaluate((section: HTMLElement): string[] => {
			const canvas: HTMLCanvasElement | null = section.querySelector('canvas');
			if (!canvas) return ['no canvas'];
			const map: DOMRect = canvas.getBoundingClientRect();
			const spans: HTMLElement[] = Array.from(
				canvas.parentElement?.querySelectorAll<HTMLElement>('span') ?? [],
			);
			const found: string[] = [];
			if (spans.length !== 8) found.push(`expected 8 labels, found ${spans.length}`);
			spans.forEach((span: HTMLElement, index: number): void => {
				const box: DOMRect = span.getBoundingClientRect();
				const text: string = span.textContent ?? '';
				if (
					box.left < map.left - 0.5 ||
					box.top < map.top - 0.5 ||
					box.right > map.right + 0.5 ||
					box.bottom > map.bottom + 0.5
				)
					found.push(`${text} is outside the map`);
				if (span.scrollWidth > span.clientWidth) found.push(`${text} is clipped`);
				for (const other of spans.slice(index + 1)) {
					const next: DOMRect = other.getBoundingClientRect();
					if (
						box.left < next.right &&
						next.left < box.right &&
						box.top < next.bottom &&
						next.top < box.bottom
					)
						found.push(`${text} overlaps ${other.textContent ?? ''}`);
				}
			});
			return found;
		});

		expect(problems).toEqual([]);
	});
}

test('should hide the canvas and its labels from assistive technology and keep the states in the panels', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);

	const hidden: Locator = office(page).locator('[aria-hidden="true"]').first();
	await expect(hidden.locator('canvas')).toHaveCount(1);
	await expect(hidden).toContainText('ativo');
	await expect(office(page)).toMatchAriaSnapshot(`- region "Escritório"`);
	expect(await office(page).ariaSnapshot()).not.toMatch(/ativo|sem sinal|nunca|alpha/);

	const team: Locator = page.getByRole('region', { name: 'Time', exact: true });
	await expect(team.getByRole('listitem').filter({ hasText: 'alpha' }).first()).toBeVisible();
	await expect(team.getByRole('listitem').filter({ hasText: 'beta' })).toContainText('Sem sinal');
	await expect(team.getByRole('listitem').filter({ hasText: 'gamma' })).toContainText(
		'Não chamado nesta sessão',
	);
});

test('should label finished, lost and never called robots when another session is chosen', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);

	await page.getByRole('combobox', { name: 'Sessão' }).selectOption('demo-2');

	await expectStates(page, 'gamma', ['concluído']);
	await expectStates(page, 'beta', ['sem sinal']);
	await expectStates(page, 'alpha', ['nunca']);
	await expectNoSeriousViolations(page);
});

test('should switch a working robot to no signal when the session stays silent for 15 minutes', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await open(page);
	await expectStates(page, 'alpha', ['ativo']);

	await page.clock.fastForward('16:00');

	await expectStates(page, 'alpha', ['sem sinal']);
	await expectStates(page, 'beta', ['sem sinal']);
	await expectStates(page, 'gamma', ['nunca']);
});

test('should draw the same office when the page is opened again', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const picture = (): Promise<string> =>
		office(page)
			.locator('canvas')
			.evaluate((canvas: HTMLCanvasElement): string => canvas.toDataURL());
	const settled = async (): Promise<string> => {
		await expectStates(page, 'beta', ['ativo', 'sem sinal']);
		let previous: string = '';
		await expect
			.poll(async (): Promise<boolean> => {
				const current: string = await picture();
				const same: boolean = current === previous;
				previous = current;
				return same;
			})
			.toBe(true);
		return previous;
	};

	await open(page);
	const first: string = await settled();
	const painted: boolean = await office(page)
		.locator('canvas')
		.evaluate(
			(canvas: HTMLCanvasElement): boolean =>
				canvas
					.getContext('2d')
					?.getImageData(0, 0, canvas.width, canvas.height)
					.data.some((value: number): boolean => value !== 0) ?? false,
		);
	expect(painted).toBe(true);

	await page.reload();

	expect(await settled()).toBe(first);
});
