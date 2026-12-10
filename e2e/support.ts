import AxeBuilder from '@axe-core/playwright';
import {
	expect,
	test as base,
	type BrowserContext,
	type ConsoleMessage,
	type Page,
	type PlaywrightTestArgs,
	type PlaywrightTestOptions,
	type PlaywrightWorkerArgs,
	type PlaywrightWorkerOptions,
	type TestType,
	type WebSocket,
} from '@playwright/test';

export interface Observed {
	external: string[];
	errors: string[];
}

type Violation = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

export const test: TestType<
	PlaywrightTestArgs & PlaywrightTestOptions & { observed: Observed },
	PlaywrightWorkerArgs & PlaywrightWorkerOptions
> = base.extend<{ observed: Observed }>({
	observed: [
		async (
			{ context, baseURL }: { context: BrowserContext; baseURL: string | undefined },
			use: (value: Observed) => Promise<void>,
		): Promise<void> => {
			const observed: Observed = { external: [], errors: [] };
			context.on('request', (request: { url(): string }): void => {
				const url: string = request.url();
				if (!url.startsWith('data:') && !url.startsWith(`${baseURL}/`))
					observed.external.push(url);
			});
			context.on('page', (page: Page): void => {
				page.on('websocket', (socket: WebSocket): void => {
					observed.external.push(socket.url());
				});
				page.on('pageerror', (error: Error): void => {
					observed.errors.push(error.message);
				});
				page.on('console', (message: ConsoleMessage): void => {
					if (message.type() === 'error') observed.errors.push(message.text());
				});
			});

			await use(observed);

			expect(observed.external, 'requisições externas').toEqual([]);
			expect(observed.errors, 'erros no console').toEqual([]);
		},
		{ auto: true },
	],
});

export { expect };

export async function expectNoSeriousViolations(page: Page): Promise<void> {
	const { violations }: { violations: Violation[] } = await new AxeBuilder({ page }).analyze();
	const serious: { id: string; targets: string[] }[] = violations
		.filter(
			(violation: Violation): boolean =>
				violation.impact === 'serious' || violation.impact === 'critical',
		)
		.map(({ id, nodes }: Violation): { id: string; targets: string[] } => ({
			id,
			targets: nodes.map((node: Violation['nodes'][number]): string => node.target.join(' ')),
		}));
	expect(serious).toEqual([]);
}
