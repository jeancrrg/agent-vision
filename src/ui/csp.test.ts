import { describe, expect, it } from 'vitest';
import { cspMetaPlugin } from '../../csp';
import vercelRaw from '../../vercel.json?raw';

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

const vercel: VercelConfig = JSON.parse(vercelRaw) as VercelConfig;
const headerPolicy: string = vercel.headers
	.find((rule: VercelRule) => rule.source === '/(.*)')!
	.headers.find((header: VercelHeader) => header.key === 'Content-Security-Policy')!.value;

const directives = (policy: string): string[] =>
	policy
		.split(';')
		.map((directive: string) => directive.trim())
		.filter(Boolean)
		.sort();

const plugin: ReturnType<typeof cspMetaPlugin> = cspMetaPlugin(headerPolicy);
const [tag] = plugin.transformIndexHtml();

describe('US-04: CSP em <meta> (arquitetura §7, RNF02)', () => {
	it('só é injetada no build de produção', () => {
		expect(plugin.apply).toBe('build');
		expect(tag).toMatchObject({
			tag: 'meta',
			attrs: { 'http-equiv': 'Content-Security-Policy' },
			injectTo: 'head-prepend',
		});
	});

	it('é a mesma do vercel.json, sem frame-ancestors', () => {
		expect(directives(tag!.attrs.content)).toEqual(
			directives(headerPolicy).filter((d: string) => !d.startsWith('frame-ancestors')),
		);
		expect(headerPolicy).toContain("frame-ancestors 'none'");
	});

	it('é a política descrita na arquitetura', () => {
		expect(directives(tag!.attrs.content)).toEqual(
			directives(
				"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
			),
		);
	});
});
