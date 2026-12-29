import type { BrowserContext, Locator, Page, Route } from '@playwright/test';
import type { Tokens } from '../src/contract/event';
import { CONTRACT_VERSION } from '../src/contract/version';
import { createUlid } from '../src/collector/ulid';
import { addProject, replaceDirectoryPicker, seed, type Seed } from './projects-harness';
import { expect } from './support';

export const PROJECT_FOLDER: string = 'loja/.claude';
export const EVENTS_FOLDER: string = `${PROJECT_FOLDER}/agent-vision/events`;
export const REALTIME_MS: number = 3000;

export type EventDetail = Record<string, unknown>;

export interface CallSpec {
	session: string;
	agentId: string;
	agentType: string;
	callerId: string | null;
	description: string;
	secondsAgo: number;
	promptId: string;
}

const agentFile = (name: string): string => `---\nname: ${name}\n---\nagente sintético\n`;

const WORKER_FAILURE_PRELUDE: string = `
const originalValues = FileSystemDirectoryHandle.prototype.values;
FileSystemDirectoryHandle.prototype.values = function () {
	const iterator = originalValues.call(this);
	return (async function* () {
		for await (const entry of iterator) {
			if (entry.name === 'bloqueado.jsonl') throw new DOMException('bloqueado', 'NotAllowedError');
			yield entry;
		}
	})();
};
`;

export function eventLine(session: string, secondsAgo: number, detail: EventDetail): string {
	const time: number = Date.now() - secondsAgo * 1000;
	return `${JSON.stringify({
		v: CONTRACT_VERSION,
		id: createUlid(time),
		time: new Date(time).toISOString(),
		source: 'claude-code',
		collector: '0.0.0',
		session,
		...detail,
	})}\n`;
}

export function sessionLines(session: string, secondsAgo: number, promptId: string): string {
	return (
		eventLine(session, secondsAgo, { event: 'session_start', reason: 'startup' }) +
		eventLine(session, secondsAgo - 1, { event: 'request', auto: false, promptId })
	);
}

export function callStartLines(spec: CallSpec): string {
	const { session, agentId, agentType, callerId, description, secondsAgo, promptId }: CallSpec =
		spec;
	const toolUseId: string = `tool-${agentId}`;
	return (
		eventLine(session, secondsAgo + 0.2, {
			event: 'agent_call',
			toolUseId,
			agentType,
			callerId,
			description,
			promptId,
		}) +
		eventLine(session, secondsAgo + 0.1, {
			event: 'agent_link',
			toolUseId,
			agentId,
			agentType,
		}) +
		eventLine(session, secondsAgo, { event: 'agent_start', agentId, agentType, promptId })
	);
}

export function callStopLine(
	session: string,
	agentId: string,
	secondsAgo: number,
	tokens: Tokens | null,
): string {
	return eventLine(session, secondsAgo, { event: 'agent_stop', agentId, tokens });
}

export function agentFiles(...names: string[]): Seed {
	const files: Seed = {};
	for (const name of names) files[`${PROJECT_FOLDER}/agents/${name}.md`] = agentFile(name);
	return files;
}

export async function appendText(page: Page, path: string, text: string): Promise<void> {
	await page.evaluate(
		async ([target, content]: [string, string]): Promise<void> => {
			const parts: string[] = target.split('/');
			const name: string = parts.pop() ?? '';
			let directory: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
			for (const part of parts) {
				directory = await directory.getDirectoryHandle(part, { create: true });
			}
			const file: FileSystemFileHandle = await directory.getFileHandle(name, {
				create: true,
			});
			const size: number = (await file.getFile()).size;
			const writable: FileSystemWritableFileStream = await file.createWritable({
				keepExistingData: true,
			});
			await writable.write({ type: 'write', position: size, data: content });
			await writable.close();
		},
		[path, text] as [string, string],
	);
}

export async function removeEntry(page: Page, path: string): Promise<void> {
	await page.evaluate(async (target: string): Promise<void> => {
		const parts: string[] = target.split('/');
		const name: string = parts.pop() ?? '';
		let directory: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
		for (const part of parts) directory = await directory.getDirectoryHandle(part);
		await directory.removeEntry(name, { recursive: true });
	}, path);
}

export async function addLiveProject(
	context: BrowserContext,
	page: Page,
	files: Seed,
	team: string[] = ['alpha', 'beta', 'gamma'],
): Promise<void> {
	await replaceDirectoryPicker(context);
	await page.goto('/');
	await expect(page.getByText(/Nenhum projeto ainda/)).toBeVisible();
	await seed(page, { ...agentFiles(...team), ...files });
	await addProject(page, PROJECT_FOLDER, 'loja');
}

export async function goToLive(page: Page): Promise<void> {
	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
	await page
		.getByRole('navigation', { name: 'Seções' })
		.getByRole('link', { name: 'Ao vivo', exact: true })
		.click();
}

export async function leaveLive(page: Page): Promise<void> {
	await page
		.getByRole('navigation', { name: 'Seções' })
		.getByRole('link', { name: 'Monitoramento', exact: true })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Monitoramento' })).toBeVisible();
}

export async function setVisibility(page: Page, state: 'hidden' | 'visible'): Promise<void> {
	await page.evaluate((next: string): void => {
		Object.defineProperty(document, 'visibilityState', {
			configurable: true,
			get: (): string => next,
		});
		document.dispatchEvent(new Event('visibilitychange'));
	}, state);
}

export async function holdsWithout(page: Page, text: string, ms: number): Promise<boolean> {
	return page
		.waitForFunction(
			(expected: string): boolean => document.body.innerText.includes(expected),
			text,
			{
				timeout: ms,
			},
		)
		.then(
			(): boolean => false,
			(): boolean => true,
		);
}

export async function injectListingFailure(context: BrowserContext): Promise<void> {
	await context.route(/\/assets\/live\.worker[^/]*\.js/, async (route: Route): Promise<void> => {
		const response: Awaited<ReturnType<Route['fetch']>> = await route.fetch();
		const body: string = await response.text();
		await route.fulfill({ response, body: `${WORKER_FAILURE_PRELUDE}\n${body}` });
	});
}

export async function useDarkTheme(page: Page): Promise<void> {
	const light: string = await page
		.locator('body')
		.evaluate((body: HTMLElement): string => getComputedStyle(body).backgroundColor);
	await page.getByRole('button', { name: 'Usar tema escuro' }).click();
	await page.mouse.move(0, 700);
	await expect(page.locator('body')).not.toHaveCSS('background-color', light);
}

export const tree = (page: Page): Locator =>
	page.getByRole('region', { name: 'Árvore de chamadas' });
export const sequence = (page: Page): Locator =>
	page.getByRole('region', { name: 'Sequência de chamadas' });
export async function showTab(page: Page, name: 'Árvore' | 'Sequência'): Promise<void> {
	const tab: Locator = page.getByRole('tab', { name, exact: true });
	await tab.click();
	await expect(tab).toHaveAttribute('aria-selected', 'true');
}
export const team = (page: Page): Locator =>
	page.getByRole('region', { name: 'Time', exact: true });
export const counters = (page: Page): Locator =>
	page.getByRole('region', { name: 'Resumo ao vivo' }).getByRole('listitem');
export const node = (page: Page, description: string): Locator =>
	tree(page).getByRole('treeitem').filter({ hasText: description });
export const emptyTitle = (page: Page): Locator =>
	page.getByRole('heading', { level: 2, name: 'Luzes apagadas' });
export const errorTitle = (page: Page): Locator =>
	page.getByRole('heading', { level: 2, name: 'Não foi possível ler os eventos' });
