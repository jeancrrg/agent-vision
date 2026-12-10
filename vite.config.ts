import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { cspMetaPlugin } from './csp.ts';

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
	readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;
const securityHeaders: Record<string, string> = Object.fromEntries(
	(vercel.headers.find((rule: VercelRule) => rule.source === '/(.*)')?.headers ?? []).map(
		(header: VercelHeader): [string, string] => [header.key, header.value],
	),
);

const policy: string | undefined = securityHeaders['Content-Security-Policy'];
if (!policy) throw new Error('vercel.json sem Content-Security-Policy');

export default defineConfig({
	plugins: [react(), cspMetaPlugin(policy)],
	build: {
		modulePreload: { polyfill: false },
		assetsInlineLimit: 0,
	},
	preview: { headers: securityHeaders },
});
