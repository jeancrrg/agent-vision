import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

const vercel = JSON.parse(
  readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;

const rule = (source: string) =>
  Object.fromEntries(
    (vercel.headers.find((entry) => entry.source === source)?.headers ?? []).map((header) => [
      header.key.toLowerCase(),
      header.value,
    ]),
  );

test('US-04: o preview envia os cabeçalhos de segurança do vercel.json', async ({ page }) => {
  const headers = (await page.goto('/'))!.headers();
  const expected = rule('/(.*)');

  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toBe(expected['permissions-policy']);
  for (const feature of ['camera', 'microphone', 'geolocation']) {
    expect(headers['permissions-policy']).toContain(`${feature}=()`);
  }
});

test('US-04: o vercel.json define o cache dos arquivos publicados (ADR-015)', () => {
  expect(rule('/assets/(.*)')['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(rule('/')['cache-control']).toBe('no-cache');
  expect(rule('/index.html')['cache-control']).toBe('no-cache');
});
