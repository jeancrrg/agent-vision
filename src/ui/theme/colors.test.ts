import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dark as darkTs, light as lightTs } from '../tokens/tokens';

const css: string = readFileSync('src/ui/tokens/tokens.css', 'utf8').replace(
	/\/\*[\s\S]*?\*\//g,
	'',
);

function themeBlock(selector: string): Map<string, string> {
	const start: number = css.indexOf(`${selector} {`);
	if (start < 0) throw new Error(`Bloco ${selector} não encontrado`);
	const body: string = css.slice(start, css.indexOf('}', start));
	return new Map(
		[...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m: RegExpExecArray) => [
			m[1]!,
			m[2]!.trim(),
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
const dark: Map<string, string> = themeBlock('[data-theme="dark"]');

const surfaces: string[] = ['bg', 'surface-1', 'surface-2', 'surface-3'];
const texts: string[] = [
	'text',
	'text-2',
	'text-muted',
	'accent',
	'state-active',
	'state-done',
	'state-no-signal',
	'state-idle',
	'state-never',
	'danger',
	'orchestrator',
	...Array.from({ length: 12 }, (_: unknown, i: number) => `a${i + 1}`),
];

const added: string[] = [
	'backdrop',
	'scene-bg',
	'scene-wall',
	'scene-shade',
	'scene-label',
	'robot-visor',
	'robot-mouth',
	'robot-neck',
	'robot-metal',
	'robot-waist',
];

describe('tokens.css', () => {
	it('should define the same theme tokens in both themes when a token is overridden', () => {
		const themed: string[] = [...dark.keys()].sort();
		expect(themed.length).toBeGreaterThanOrEqual(30);
		expect(themed.filter((token: string): boolean => !light.has(token))).toEqual([]);
		expect(themed).toEqual(Object.keys(darkTs).sort());
	});

	it.each(added)('should define %s when either theme is active', (token: string) => {
		expect(light.get(token)).toBeTruthy();
		expect(dark.get(token)).toBeTruthy();
	});

	describe.each([
		['dark', dark, darkTs],
		['light', light, lightTs],
	])(
		'%s theme',
		(_name: string, theme: Map<string, string>, mirror: Readonly<Record<string, string>>) => {
			const color = (token: string): string => {
				const value: string | undefined = theme.get(token);
				if (!value || !/^#[0-9a-f]{6}$/i.test(value))
					throw new Error(`token ausente ou não hexadecimal: ${token}`);
				return value;
			};

			it.each(Object.entries(mirror))(
				'should match tokens.ts when reading %s',
				(token: string, value: string) => {
					expect(theme.get(token)).toBe(value);
				},
			);

			it.each(texts)(
				'should give text %s a 4.5:1 contrast when drawn over any surface',
				(token: string) => {
					for (const surface of surfaces) {
						expect(
							contrast(color(token), color(surface)),
							surface,
						).toBeGreaterThanOrEqual(4.5);
					}
				},
			);

			it('should give a 4.5:1 contrast when text is drawn on the accent', () => {
				expect(contrast(color('on-accent'), color('accent'))).toBeGreaterThanOrEqual(4.5);
			});

			it.each(['border-strong', 'focus'])(
				'should give %s a 3:1 contrast when drawn over any surface',
				(token: string) => {
					for (const surface of surfaces) {
						expect(
							contrast(color(token), color(surface)),
							surface,
						).toBeGreaterThanOrEqual(3);
					}
				},
			);
		},
	);
});

const sheets: string[] = readdirSync('src/ui', { recursive: true, encoding: 'utf8' })
	.map((path: string): string => join('src/ui', path).replaceAll('\\', '/'))
	.filter((path: string): boolean => path.endsWith('.css'));

describe('stylesheets', () => {
	const declared: Set<string> = new Set<string>(['--sprite-base']);
	for (const sheet of sheets) {
		for (const match of readFileSync(sheet, 'utf8').matchAll(/(--[\w-]+)\s*:/g))
			declared.add(match[1]!);
	}

	// Set on the element by its component, so they count for that stylesheet alone and only
	// while the component really sets them.
	function setInline(path: string): string[] {
		if (path !== 'src/ui/scene/screen-lines/screen-lines.module.css') return [];
		const component: string = readFileSync(
			'src/ui/scene/screen-lines/screen-lines.tsx',
			'utf8',
		);
		return ['--art', '--delay'].filter((name: string): boolean =>
			component.includes(`'${name}':`),
		);
	}

	it.each(sheets)(
		'should use only declared custom properties when reading %s',
		(path: string) => {
			const inline: string[] = setInline(path);
			const unresolved: string[] = [
				...readFileSync(path, 'utf8').matchAll(/var\(\s*(--[\w-]+)/g),
			]
				.map((match: RegExpExecArray): string => match[1]!)
				.filter((name: string): boolean => !declared.has(name) && !inline.includes(name));
			expect(unresolved).toEqual([]);
		},
	);

	it.each(sheets)('should keep the focus outline when reading %s', (path: string) => {
		expect(readFileSync(path, 'utf8')).not.toMatch(/outline(-style)?:\s*(none|0)\b/);
	});

	it('should have replaced the previous palette when the design tokens are adopted', () => {
		expect(sheets).not.toContain('src/ui/theme/colors.css');
		expect(
			sheets.filter((path: string): boolean =>
				/--color-|--sprite-agent-/.test(readFileSync(path, 'utf8')),
			),
		).toEqual([]);
	});
});
