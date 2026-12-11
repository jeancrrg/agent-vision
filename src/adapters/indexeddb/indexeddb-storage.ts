import type { Storage } from '../../ports/storage';

const DATABASE: string = 'agent-vision';
const VERSION: number = 1;
const STORE: string = 'values';
const FAILURE: string = 'Falha ao acessar o IndexedDB';

export function createIndexedDbStorage(factory: IDBFactory = indexedDB): Storage {
	const open = (): Promise<IDBDatabase> =>
		new Promise((resolve: (database: IDBDatabase) => void, reject: (reason: Error) => void) => {
			const request: IDBOpenDBRequest = factory.open(DATABASE, VERSION);
			request.onupgradeneeded = (): void => {
				request.result.createObjectStore(STORE);
			};
			request.onsuccess = (): void => resolve(request.result);
			request.onerror = (): void => reject(request.error ?? new Error(FAILURE));
		});

	async function run(
		mode: IDBTransactionMode,
		operation: (store: IDBObjectStore) => IDBRequest,
	): Promise<unknown> {
		const database: IDBDatabase = await open();
		try {
			return await new Promise<unknown>(
				(resolve: (value: unknown) => void, reject: (reason: Error) => void) => {
					const transaction: IDBTransaction = database.transaction(STORE, mode);
					const request: IDBRequest = operation(transaction.objectStore(STORE));
					transaction.oncomplete = (): void => resolve(request.result);
					transaction.onabort = (): void =>
						reject(transaction.error ?? new Error(FAILURE));
				},
			);
		} finally {
			database.close();
		}
	}

	return {
		get: (key: string) => run('readonly', (store: IDBObjectStore) => store.get(key)),

		async set(key: string, value: unknown): Promise<void> {
			await run('readwrite', (store: IDBObjectStore) => store.put(value, key));
		},

		async delete(key: string): Promise<void> {
			await run('readwrite', (store: IDBObjectStore) => store.delete(key));
		},
	};
}
