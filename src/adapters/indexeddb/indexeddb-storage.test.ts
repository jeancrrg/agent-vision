import { describe, expect, it } from 'vitest';
import type { Storage } from '../../ports/storage';
import { createIndexedDbStorage } from './indexeddb-storage';

interface Behaviour {
	openError?: Error | null;
	abortError?: Error | null;
}

interface Fake {
	factory: IDBFactory;
	opened: [string, number][];
	closed: number;
}

interface FakeRequest {
	result?: unknown;
	error?: Error | null;
	onupgradeneeded?: () => void;
	onsuccess?: () => void;
	onerror?: () => void;
}

interface FakeTransaction {
	error?: Error | null;
	oncomplete?: () => void;
	onabort?: () => void;
	objectStore?: () => unknown;
}

function fakeIndexedDb({ openError, abortError }: Behaviour = {}): Fake {
	const values: Map<string, unknown> = new Map<string, unknown>();
	let created: boolean = false;
	const fake: Fake = { factory: {} as IDBFactory, opened: [], closed: 0 };

	function transaction(): FakeTransaction {
		const current: FakeTransaction = {};
		const run = (operation: () => unknown): FakeRequest => {
			const request: FakeRequest = {};
			queueMicrotask(() => {
				if (abortError !== undefined) {
					current.error = abortError;
					current.onabort?.();
					return;
				}
				request.result = operation();
				current.oncomplete?.();
			});
			return request;
		};
		current.objectStore = () => ({
			get: (key: string) => run(() => values.get(key)),
			put: (value: unknown, key: string) => run(() => void values.set(key, value)),
			delete: (key: string) => run(() => void values.delete(key)),
		});
		return current;
	}

	const database: unknown = {
		createObjectStore: () => {
			created = true;
		},
		transaction,
		close: () => {
			fake.closed += 1;
		},
	};

	fake.factory = {
		open: (name: string, version: number) => {
			fake.opened.push([name, version]);
			const request: FakeRequest = { result: database, error: openError };
			queueMicrotask(() => {
				if (openError !== undefined) {
					request.onerror?.();
					return;
				}
				if (!created) request.onupgradeneeded?.();
				request.onsuccess?.();
			});
			return request;
		},
	} as unknown as IDBFactory;
	return fake;
}

describe('createIndexedDbStorage', () => {
	it('should store, read and delete a value, closing the database each time', async () => {
		const fake: Fake = fakeIndexedDb();
		const storage: Storage = createIndexedDbStorage(fake.factory);

		await expect(storage.get('projects')).resolves.toBeUndefined();
		await storage.set('projects', [{ id: 'a' }]);
		await expect(storage.get('projects')).resolves.toEqual([{ id: 'a' }]);
		await storage.delete('projects');
		await expect(storage.get('projects')).resolves.toBeUndefined();

		expect(fake.opened).toHaveLength(5);
		expect(fake.opened[0]).toEqual(['agent-vision', 1]);
		expect(fake.closed).toBe(5);
	});

	it.each([
		[new Error('bloqueado'), 'bloqueado'],
		[null, 'Falha ao acessar o IndexedDB'],
	])(
		'should reject when the database cannot be opened with %s',
		async (openError: Error | null, message: string) => {
			const storage: Storage = createIndexedDbStorage(fakeIndexedDb({ openError }).factory);

			await expect(storage.get('projects')).rejects.toThrow(message);
		},
	);

	it.each([
		[new Error('cota excedida'), 'cota excedida'],
		[null, 'Falha ao acessar o IndexedDB'],
	])(
		'should reject and close the database when the transaction aborts with %s',
		async (abortError: Error | null, message: string) => {
			const fake: Fake = fakeIndexedDb({ abortError });

			await expect(createIndexedDbStorage(fake.factory).set('projects', [])).rejects.toThrow(
				message,
			);

			expect(fake.closed).toBe(1);
		},
	);
});
