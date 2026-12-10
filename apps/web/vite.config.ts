import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { cspMetaPlugin } from './csp.ts';

interface VercelConfig {
	headers: { source: string; headers: { key: string; value: string }[] }[];
}

const vercel = JSON.parse(
	readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;
const securityHeaders = Object.fromEntries(
	(vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? []).map((header) => [
		header.key,
		header.value,
	]),
);

const policy = securityHeaders['Content-Security-Policy'];
if (!policy) throw new Error('vercel.json sem Content-Security-Policy');

export default defineConfig({
	plugins: [react(), cspMetaPlugin(policy)],
	build: {
		modulePreload: { polyfill: false },
		assetsInlineLimit: 0,
	},
	preview: { headers: securityHeaders },
});
