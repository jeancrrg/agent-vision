import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const src = 'apps/web/src';
const elements = (...types) => ({ element: { types } });

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    '.vercel/',
    '.claude/',
    'docs/',
    'fixtures/',
    'sandbox/',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['apps/web/{vite,playwright}.config.ts', 'apps/web/e2e/**'],
    languageOptions: {
      parserOptions: { projectService: false, project: 'apps/web/tsconfig.node.json' },
    },
  },
  {
    files: ['**/*.js', 'packages/**', '*.config.ts', 'vitest.setup.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: [`${src}/**/*.{ts,tsx}`],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.flat.recommended.rules,
  },

  // Camadas da arquitetura hexagonal (arquitetura §4.1, ADR-006)
  {
    files: [`${src}/**/*.{ts,tsx}`],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/include': [`${src}/**/*`, 'packages/contract/src/**/*'],
      'boundaries/elements': [
        { type: 'domain', pattern: `${src}/domain` },
        { type: 'application', pattern: `${src}/application` },
        { type: 'ports', pattern: `${src}/ports` },
        { type: 'adapters', pattern: `${src}/adapters/*`, capture: ['adapter'] },
        { type: 'worker', pattern: `${src}/worker` },
        { type: 'ui', pattern: `${src}/ui` },
        { type: 'contract', pattern: 'packages/contract/src' },
      ],
      'boundaries/files': [
        { category: 'main', pattern: `${src}/main.tsx` },
        { category: 'test', pattern: `${src}/**/*.test.{ts,tsx}` },
      ],
      'import/resolver': {
        typescript: { project: ['apps/web/tsconfig.json'] },
      },
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: elements('domain'), allow: { to: elements('domain', 'contract') } },
            { from: elements('ports'), allow: { to: elements('ports', 'domain', 'contract') } },
            {
              from: elements('application'),
              allow: { to: elements('application', 'domain', 'ports', 'contract') },
            },
            {
              from: elements('adapters'),
              allow: { to: elements('ports', 'domain', 'contract') },
            },
            {
              // um adaptador não depende de outro; a composição fica no worker e no main.tsx
              from: elements('adapters'),
              allow: {
                to: {
                  element: {
                    type: 'adapters',
                    captured: { adapter: '{{ from.element.captured.adapter }}' },
                  },
                },
              },
            },
            {
              from: elements('worker'),
              allow: {
                to: elements('worker', 'application', 'domain', 'ports', 'adapters', 'contract'),
              },
            },
            { from: elements('ui'), allow: { to: elements('ui', 'application', 'domain') } },
            // a UI conhece o protocolo do worker só pelos tipos
            {
              from: elements('ui'),
              allow: { to: elements('worker'), dependency: { kind: 'type' } },
            },
            {
              from: { file: { categories: 'main' } },
              allow: { to: elements('ui', 'application', 'domain', 'ports', 'adapters', 'worker') },
            },
            {
              // testes de casos de uso e de tela montam a pasta em memória (ADR-012)
              from: {
                element: { types: ['application', 'worker', 'ui'] },
                file: { categories: 'test' },
              },
              allow: { to: elements('adapters', 'ports') },
            },
          ],
        },
      ],
    },
  },

  // Domínio puro: sem React, DOM, rede ou I/O (RNF25)
  {
    files: [`${src}/domain/**/*.{ts,tsx}`],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(react|react-dom|react-router|zustand|node:|fs$|path$)',
              message: 'O domínio não depende de React, navegador ou sistema de arquivos (RNF25).',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
        'XMLHttpRequest',
        'WebSocket',
        'setTimeout',
        'setInterval',
      ],
    },
  },
  prettier,
);
