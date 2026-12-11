import { defineConfig, devices } from '@playwright/test';

const ci: boolean = Boolean(process.env.CI);

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: ci,
	retries: ci ? 1 : 0,
	reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		locale: 'pt-BR',
		trace: 'retain-on-failure',
	},
	projects: [
		{
			name: 'chromium',
			testIgnore: '**/collector-timing.spec.ts',
			use: { ...devices['Desktop Chrome'] },
		},
		{
			name: 'collector-timing',
			testMatch: '**/collector-timing.spec.ts',
			dependencies: ['chromium'],
			fullyParallel: false,
			workers: 1,
			use: { ...devices['Desktop Chrome'] },
		},
	],
	webServer: {
		command: 'vite build && vite preview --port 4173 --strictPort',
		url: 'http://localhost:4173',
		reuseExistingServer: false,
	},
});
