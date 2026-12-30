import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const src = 'src';
const elements = (...types) => ({ element: { types } });

export default defineConfig(
	globalIgnores([
		'**/dist/',
		'generated/',
		'**/coverage/',
		'**/playwright-report/',
		'**/test-results/',
		'agent-vision/',
		'.vercel/',
		'.claude/',
		'docs/',
		'fixtures/',
		'sandbox/',
		'src/ui/tokens/',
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
		files: [
			'vite.config.ts',
			'csp.ts',
			'playwright.config.ts',
			'vitest.config.ts',
			'vitest.setup.ts',
			'e2e/**',
		],
		languageOptions: {
			parserOptions: { projectService: false, project: 'tsconfig.node.json' },
		},
	},
	{
		files: [
			'**/*.js',
			'scripts/**/*.mjs',
			'src/collector/**',
			'src/contract/**',
			'*.config.ts',
			'vitest.setup.ts',
		],
		languageOptions: { globals: globals.node },
	},
	{
		files: [`${src}/**/*.{ts,tsx}`],
		languageOptions: { globals: globals.browser },
		plugins: { 'react-hooks': reactHooks },
		rules: reactHooks.configs.flat.recommended.rules,
	},

	{
		files: [`${src}/**/*.{ts,tsx}`],
		plugins: { boundaries },
		settings: {
			'boundaries/root-path': import.meta.dirname,
			'boundaries/include': [`${src}/**/*`],
			'boundaries/elements': [
				{ type: 'domain', pattern: `${src}/domain` },
				{ type: 'application', pattern: `${src}/application` },
				{ type: 'ports', pattern: `${src}/ports` },
				{ type: 'adapters', pattern: `${src}/adapters/*`, capture: ['adapter'] },
				{ type: 'worker', pattern: `${src}/worker` },
				{ type: 'ui', pattern: `${src}/ui` },
				{ type: 'contract', pattern: `${src}/contract` },
				{ type: 'collector', pattern: `${src}/collector` },
			],
			'boundaries/files': [
				{ category: 'main', pattern: `${src}/main.tsx` },
				{ category: 'test', pattern: `${src}/**/*.test.{ts,tsx}` },
			],
			'import/resolver': {
				typescript: { project: ['tsconfig.json', 'tsconfig.node.json'] },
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
						{ from: elements('collector'), allow: { to: elements('contract') } },
						{
							from: elements('ports'),
							allow: { to: elements('ports', 'domain', 'contract') },
						},
						{
							from: elements('application'),
							allow: { to: elements('application', 'domain', 'ports', 'contract') },
						},
						{
							from: elements('adapters'),
							allow: { to: elements('ports', 'domain', 'contract') },
						},
						{
							from: elements('adapters'),
							allow: {
								to: {
									element: {
										type: 'adapters',
										captured: {
											adapter: '{{ from.element.captured.adapter }}',
										},
									},
								},
							},
						},
						{
							from: elements('worker'),
							allow: {
								to: elements(
									'worker',
									'application',
									'domain',
									'ports',
									'adapters',
									'contract',
								),
							},
						},
						{
							from: elements('ui'),
							allow: { to: elements('ui', 'application', 'domain') },
						},
						{
							from: elements('ui'),
							allow: { to: elements('worker'), dependency: { kind: 'type' } },
						},
						{
							from: { file: { categories: 'main' } },
							allow: {
								to: elements(
									'ui',
									'application',
									'domain',
									'ports',
									'adapters',
									'worker',
								),
							},
						},
						{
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

	{
		files: ['**/*.{ts,tsx}'],
		rules: {
			'@typescript-eslint/typedef': [
				'error',
				{
					arrayDestructuring: false,
					arrowParameter: true,
					memberVariableDeclaration: true,
					objectDestructuring: false,
					parameter: true,
					propertyDeclaration: true,
					variableDeclaration: true,
					variableDeclarationIgnoreFunction: true,
				},
			],
			'@typescript-eslint/explicit-function-return-type': [
				'error',
				{
					allowExpressions: true,
					allowTypedFunctionExpressions: true,
					allowHigherOrderFunctions: true,
				},
			],
		},
	},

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
							message:
								'O domínio não depende de React, navegador ou sistema de arquivos (RNF25).',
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
