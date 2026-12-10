import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { cspMetaPlugin } from './csp.ts';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

// O preview repete os cabeçalhos globais do vercel.json, para o E2E exercitar a mesma CSP.
const vercel = JSON.parse(
  readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'),
) as VercelConfig;
const securityHeaders = Object.fromEntries(
  (vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? []).map((header) => [
    header.key,
    header.value,
  ]),
);

// uma só fonte para a política: o <meta> do build deriva do cabeçalho
const policy = securityHeaders['Content-Security-Policy'];
if (!policy) throw new Error('vercel.json sem Content-Security-Policy');

export default defineConfig({
  plugins: [react(), cspMetaPlugin(policy)],
  build: {
    // o polyfill usa fetch, bloqueado por connect-src 'none'; Chrome e Edge não precisam dele
    modulePreload: { polyfill: false },
    // evita recursos em data: (fontes seriam bloqueadas pela CSP)
    assetsInlineLimit: 0,
  },
  preview: { headers: securityHeaders },
});
