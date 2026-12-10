import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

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

const rule = (source: string): Record<string, string> =>
	Object.fromEntries(
		(vercel.headers.find((entry: VercelRule) => entry.source === source)?.headers ?? []).map(
			(header: VercelHeader): [string, string] => [header.key.toLowerCase(), header.value],
		),
	);

test('US-04: o preview envia os cabeçalhos de segurança do vercel.json', async ({
	page,
}: {
	page: Page;
}): Promise<void> => {
	const headers: Record<string, string> = (await page.goto('/'))!.headers();
	const expected: Record<string, string> = rule('/(.*)');

	expect(headers['x-content-type-options']).toBe('nosniff');
	expect(headers['referrer-policy']).toBe('no-referrer');
	expect(headers['permissions-policy']).toBe(expected['permissions-policy']);
	for (const feature of ['camera', 'microphone', 'geolocation']) {
		expect(headers['permissions-policy']).toContain(`${feature}=()`);
	}
});

test('US-04: o vercel.json define o cache dos arquivos publicados (ADR-015)', (): void => {
	expect(rule('/assets/(.*)')['cache-control']).toBe('public, max-age=31536000, immutable');
	expect(rule('/')['cache-control']).toBe('no-cache');
	expect(rule('/index.html')['cache-control']).toBe('no-cache');
});
