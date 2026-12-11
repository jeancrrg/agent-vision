import type { BrowserContext, Locator, Page } from '@playwright/test';
import { expect } from './support';

export interface PermissionRequest {
	name: string;
	mode: string;
	userActivation: boolean;
}

export interface PickerLog {
	pickerOptions: unknown[];
	requests: PermissionRequest[];
	reads: string[];
}

export type Disk = Record<string, string>;

export type Seed = Record<string, string | number[]>;

export async function replaceDirectoryPicker(context: BrowserContext): Promise<void> {
	await context.addInitScript((): void => {
		if (!('FileSystemDirectoryHandle' in window)) return;
		const log: PickerLog = { pickerOptions: [], requests: [], reads: [] };
		let tracking: boolean = false;
		Object.assign(window, { pickerLog: log });

		const track = <Target extends object>(target: Target, method: string): void => {
			const original: (...args: unknown[]) => unknown = Reflect.get(target, method) as (
				...args: unknown[]
			) => unknown;
			Reflect.set(target, method, function (this: FileSystemHandle, ...args: unknown[]) {
				const child: string = typeof args[0] === 'string' ? `/${args[0]}` : '';
				if (tracking) log.reads.push(`${method} ${this.name}${child}`);
				return original.apply(this, args);
			});
		};
		for (const method of ['getDirectoryHandle', 'getFileHandle', 'values', 'entries', 'keys']) {
			track(FileSystemDirectoryHandle.prototype, method);
		}
		for (const method of ['getFile', 'createWritable']) {
			track(FileSystemFileHandle.prototype, method);
		}

		Reflect.set(
			window,
			'showDirectoryPicker',
			async (options: unknown): Promise<FileSystemDirectoryHandle> => {
				tracking = false;
				log.pickerOptions.push(options);
				const path: string | null = sessionStorage.getItem('qa-pick');
				if (!path) throw new DOMException('cancelado', 'AbortError');
				let directory: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
				for (const part of path.split('/')) {
					directory = await directory.getDirectoryHandle(part);
				}
				tracking = true;
				return directory;
			},
		);

		const prototype: object = FileSystemHandle.prototype;
		const query: (descriptor: unknown) => Promise<string> = Reflect.get(
			prototype,
			'queryPermission',
		) as (descriptor: unknown) => Promise<string>;
		const request: (descriptor: unknown) => Promise<string> = Reflect.get(
			prototype,
			'requestPermission',
		) as (descriptor: unknown) => Promise<string>;
		Reflect.set(
			prototype,
			'queryPermission',
			function (this: FileSystemHandle, descriptor: unknown): Promise<string> {
				const forced: string | null = sessionStorage.getItem('qa-query');
				return forced ? Promise.resolve(forced) : query.call(this, descriptor);
			},
		);
		Reflect.set(
			prototype,
			'requestPermission',
			async function (this: FileSystemHandle, descriptor: { mode: string }): Promise<string> {
				log.requests.push({
					name: this.name,
					mode: descriptor.mode,
					userActivation: navigator.userActivation.isActive,
				});
				const result: string =
					sessionStorage.getItem('qa-request') ?? (await request.call(this, descriptor));
				if (result === 'granted') sessionStorage.removeItem('qa-query');
				return result;
			},
		);
	});
}

async function setItem(page: Page, key: string, value: string | null): Promise<void> {
	await page.evaluate(
		([name, content]: [string, string | null]): void => {
			if (content === null) sessionStorage.removeItem(name);
			else sessionStorage.setItem(name, content);
		},
		[key, value] as [string, string | null],
	);
}

export const choose = (page: Page, path: string | null): Promise<void> =>
	setItem(page, 'qa-pick', path);

export const forceQuery = (page: Page, state: 'prompt' | null): Promise<void> =>
	setItem(page, 'qa-query', state);

export const forceRequest = (page: Page, state: 'granted' | 'denied' | null): Promise<void> =>
	setItem(page, 'qa-request', state);

export async function pickerLog(page: Page): Promise<PickerLog> {
	return page.evaluate((): PickerLog => Reflect.get(window, 'pickerLog') as PickerLog);
}

export async function seed(page: Page, files: Seed): Promise<void> {
	await page.evaluate(async (entries: [string, string | number[]][]): Promise<void> => {
		for (const [path, content] of entries) {
			const parts: string[] = path.split('/');
			const name: string = parts.pop() ?? '';
			let directory: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
			for (const part of parts) {
				directory = await directory.getDirectoryHandle(part, { create: true });
			}
			if (name === '') continue;
			const file: FileSystemFileHandle = await directory.getFileHandle(name, {
				create: true,
			});
			const writable: FileSystemWritableFileStream = await file.createWritable();
			await writable.write(typeof content === 'string' ? content : new Uint8Array(content));
			await writable.close();
		}
	}, Object.entries(files));
}

export async function readDisk(page: Page): Promise<Disk> {
	return page.evaluate(async (): Promise<Disk> => {
		const disk: Disk = {};
		const walk = async (
			directory: FileSystemDirectoryHandle,
			prefix: string,
		): Promise<void> => {
			const values: AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle> = (
				directory as unknown as {
					values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
				}
			).values();
			for await (const entry of values) {
				const path: string = `${prefix}${entry.name}`;
				if (entry.kind === 'directory') {
					disk[`${path}/`] = '';
					await walk(entry, `${path}/`);
				} else {
					disk[path] = await (await entry.getFile()).text();
				}
			}
		};
		await walk(await navigator.storage.getDirectory(), '');
		return disk;
	});
}

export async function readBytes(page: Page, path: string): Promise<number[]> {
	return page.evaluate(async (target: string): Promise<number[]> => {
		const parts: string[] = target.split('/');
		const name: string = parts.pop() ?? '';
		let directory: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
		for (const part of parts) directory = await directory.getDirectoryHandle(part);
		const file: File = await (await directory.getFileHandle(name)).getFile();
		return [...new Uint8Array(await file.arrayBuffer())];
	}, path);
}

export const openOffice = (page: Page): Locator =>
	page.getByRole('button', { name: 'Abrir escritório' });

export const card = (page: Page, name: string): Locator => page.getByRole('article', { name });

export async function addProject(page: Page, path: string, name: string): Promise<void> {
	await choose(page, path);
	await openOffice(page).click();
	await page.getByRole('textbox', { name: 'Nome do projeto' }).fill(name);
	await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
	await expect(card(page, name)).toBeVisible();
}
