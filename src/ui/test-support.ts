import { act, fireEvent } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import type {
	ApplyResult,
	ListedProject,
	Monitoring,
	OpenedProject,
	OpenResult,
	ProjectCatalog,
	ProjectSetup,
	SetupPlanResult,
	SetupPreview,
	SetupProject,
} from '../application/project-catalog';

export interface Deferred<T> {
	promise: Promise<T>;
	resolve(value: T): void;
}

export function deferred<T>(): Deferred<T> {
	let resolve: (value: T) => void = () => undefined;
	const promise: Promise<T> = new Promise<T>((done: (value: T) => void) => {
		resolve = done;
	});
	return { promise, resolve };
}

export function stubDialog(): void {
	const proto: HTMLDialogElement = HTMLDialogElement.prototype;
	proto.showModal = function (this: HTMLDialogElement) {
		this.open = true;
	};
	proto.close = function (this: HTMLDialogElement) {
		this.open = false;
		this.dispatchEvent(new Event('close'));
	};
}

export async function click(element: HTMLElement): Promise<void> {
	await act(async () => {
		fireEvent.click(element);
		await Promise.resolve();
	});
}

export function targetOf(id: string = 'p1', name: string = 'loja'): SetupProject {
	return { id, name, folder: null };
}

export function listed(id: string = 'p1', name: string = 'loja'): ListedProject {
	return { id, name, setup: null, target: targetOf(id, name) };
}

export function openedProject(
	monitoring: Partial<Monitoring> = {},
	overrides: Partial<OpenedProject> = {},
): OpenedProject {
	return {
		id: 'p1',
		name: 'loja',
		monitoring: { status: 'configured', collectorAlert: null, ...monitoring },
		target: targetOf(),
		...overrides,
	};
}

export function readyResult(
	monitoring: Partial<Monitoring> = {},
	overrides: Partial<OpenedProject> = {},
): OpenResult {
	return { status: 'ready', project: openedProject(monitoring, overrides) };
}

export type FakeCatalog = { [Key in keyof ProjectCatalog]: Mock<ProjectCatalog[Key]> };

export function fakeCatalog(...results: OpenResult[]): FakeCatalog {
	const queue: OpenResult[] = results.length > 0 ? [...results] : [readyResult()];
	return {
		list: vi.fn<ProjectCatalog['list']>(() => Promise.resolve([])),
		pickRoot: vi.fn<ProjectCatalog['pickRoot']>(() => Promise.resolve({ status: 'cancelled' })),
		open: vi.fn<ProjectCatalog['open']>(() =>
			Promise.resolve(queue.length > 1 ? queue.shift()! : queue[0]!),
		),
		updateCollector: vi.fn<ProjectCatalog['updateCollector']>(() =>
			Promise.resolve({ status: 'applied' }),
		),
		remove: vi.fn<ProjectCatalog['remove']>(() => Promise.resolve()),
		lastOpened: vi.fn<ProjectCatalog['lastOpened']>(() => Promise.resolve(null)),
		markOpened: vi.fn<ProjectCatalog['markOpened']>(() => Promise.resolve()),
	};
}

export function previewOf(overrides: Partial<SetupPreview> = {}): SetupPreview {
	return {
		kind: 'install',
		addedLines: ['"Edit(/agent-vision/**)"'],
		removedLines: [],
		files: [
			{ path: 'agent-vision/collector.mjs', action: 'create' },
			{ path: '.claude/settings.local.json', action: 'update' },
		],
		...overrides,
	};
}

export interface FakeSetup extends ProjectSetup {
	planInstall: Mock<ProjectSetup['planInstall']>;
	planRemoval: Mock<ProjectSetup['planRemoval']>;
	apply: Mock<ProjectSetup['apply']>;
	release: Mock<ProjectSetup['release']>;
}

export function fakeSetup(
	options: {
		project?: SetupProject | null;
		plan?: SetupPlanResult;
		result?: ApplyResult;
	} = {},
): FakeSetup {
	const plan: SetupPlanResult = options.plan ?? { status: 'ready', preview: previewOf() };
	return {
		folderName: 'meu-projeto',
		project: options.project ?? null,
		planInstall: vi.fn<ProjectSetup['planInstall']>(() => Promise.resolve(plan)),
		planRemoval: vi.fn<ProjectSetup['planRemoval']>(() => Promise.resolve(plan)),
		apply: vi.fn<ProjectSetup['apply']>(() =>
			Promise.resolve(options.result ?? { status: 'applied' }),
		),
		release: vi.fn<ProjectSetup['release']>(),
	};
}
