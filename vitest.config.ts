import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			{
				plugins: [react()],
				test: {
					name: 'web',
					environment: 'jsdom',
					include: ['src/**/*.test.{ts,tsx}'],
					exclude: ['src/collector/**', 'src/contract/**'],
					setupFiles: ['./vitest.setup.ts'],
					sequence: { groupOrder: 0 },
				},
			},
			{
				test: {
					name: 'packages',
					environment: 'node',
					include: ['src/collector/**/*.test.ts', 'src/contract/**/*.test.ts'],
					sequence: { groupOrder: 1 },
				},
			},
		],
		coverage: {
			provider: 'v8',
			include: ['src/**/*.{ts,tsx}'],
			exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
			reporter: ['text', 'html'],
			thresholds: {
				'src/domain/**': { lines: 90 },
				'src/domain/**/{projectSession,project-session}*.ts': { branches: 100 },
			},
		},
	},
});
