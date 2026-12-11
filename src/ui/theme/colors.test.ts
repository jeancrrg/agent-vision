import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css: string = readFileSync('src/ui/theme/colors.css', 'utf8');

function themeBlock(selector: string): Map<string, string> {
	const start: number = css.indexOf(`${selector} {`);
	if (start < 0) throw new Error(`Bloco ${selector} não encontrado`);
	const body: string = css.slice(start, css.indexOf('}', start));
	return new Map(
		[...body.matchAll(/(--color-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m: RegExpExecArray) => [
			m[1]!,
			m[2]!,
		]),
	);
}

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i: number) => {
		const c: number = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x: number, y: number) => y - x);
	return (light! + 0.05) / (dark! + 0.05);
}

const light: Map<string, string> = themeBlock(':root');
const dark: Map<string, string> = themeBlock(":root[data-theme='dark']");

const surfaces: string[] = ['bg', 'surface-1', 'surface-2', 'surface-3'];
const texts: string[] = [
	'text',
	'text-2',
	'text-muted',
	'accent',
	'active',
	'done',
	'no-signal',
	'idle',
	'never-called',
	'danger',
	'gold',
	...Array.from({ length: 12 }, (_: unknown, i: number) => `agent-${i + 1}`),
];

describe('colors.css', () => {
	it('should define the same tokens in both themes', () => {
		expect([...light.keys()].sort()).toEqual([...dark.keys()].sort());
		expect(dark.size).toBeGreaterThanOrEqual(30);
	});

	describe.each([
		['dark', dark],
		['light', light],
	])('colors.css %s theme', (_name: string, theme: Map<string, string>) => {
		const color = (token: string): string => {
			const value: string | undefined = theme.get(`--color-${token}`);
			if (!value) throw new Error(`token ausente: ${token}`);
			return value;
		};

		it.each(texts)(
			'should give text %s a 4.5:1 contrast over all surfaces',
			(token: string) => {
				for (const surface of surfaces) {
					expect(contrast(color(token), color(surface)), surface).toBeGreaterThanOrEqual(
						4.5,
					);
				}
			},
		);

		it('should give text on accent a 4.5:1 contrast', () => {
			expect(contrast(color('on-accent'), color('accent'))).toBeGreaterThanOrEqual(4.5);
		});

		it('should give strong border and focus a 3:1 contrast over the surfaces', () => {
			for (const surface of surfaces) {
				expect(contrast(color('border-strong'), color(surface))).toBeGreaterThanOrEqual(3);
				expect(contrast(color('focus'), color(surface))).toBeGreaterThanOrEqual(3);
			}
		});
	});
});
