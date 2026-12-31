import { assertFolderPath } from '../../domain/folder-path';
import { decodeUtf8 } from '../../domain/utf8-text';
import type { Clock } from '../../ports/clock';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';

export interface MemoryProjectFolder extends ProjectFolder {
	appendText(path: string, content: string): void;
}

interface MemoryFile {
	bytes: Uint8Array;
	lastModified: number;
}

function lineage(path: string): string[] {
	const parts: string[] = assertFolderPath(path).split('/');
	return parts.map((_: string, i: number) => parts.slice(0, i + 1).join('/'));
}

function hasSameBytes(bytes: Uint8Array, expected: Uint8Array): boolean {
	return (
		bytes.length === expected.length &&
		bytes.every((byte: number, i: number) => byte === expected[i])
	);
}

const defer = <T>(operation: () => T): Promise<T> =>
	new Promise((resolve: (value: T | PromiseLike<T>) => void) => resolve(operation()));

export function createMemoryProjectFolder(
	name: string,
	initial: Record<string, string | Uint8Array> = {},
	clock: Clock = { now: () => new Date() },
): MemoryProjectFolder {
	const files: Map<string, MemoryFile> = new Map<string, MemoryFile>();
	const directories: Set<string> = new Set<string>();
	const encoder: TextEncoder = new TextEncoder();

	const isDirectory = (path: string): boolean =>
		directories.has(path) ||
		[...files.keys()].some((key: string) => key.startsWith(`${path}/`));
	const find = (path: string): MemoryFile | undefined => files.get(assertFolderPath(path));

	function save(path: string, bytes: Uint8Array): void {
		const underFile: boolean = lineage(path)
			.slice(0, -1)
			.some((parent: string) => files.has(parent));
		if (underFile || isDirectory(path)) throw new Error(`Não é possível gravar em "${path}"`);
		files.set(path, { bytes, lastModified: clock.now().getTime() });
	}

	for (const [path, content] of Object.entries(initial)) {
		save(path, typeof content === 'string' ? encoder.encode(content) : content.slice());
	}

	const entryKind = (path: string): DirectoryEntry['kind'] | null => {
		if (find(path)) return 'file';
		return isDirectory(path) ? 'directory' : null;
	};

	const entriesOf = (path: string): DirectoryEntry[] => {
		const prefix: string = path === '' ? '' : `${assertFolderPath(path)}/`;
		const entries: Map<string, DirectoryEntry['kind']> = new Map<
			string,
			DirectoryEntry['kind']
		>();
		for (const key of files.keys()) {
			if (!key.startsWith(prefix)) continue;
			const [child, ...rest] = key.slice(prefix.length).split('/');
			entries.set(child!, rest.length > 0 ? 'directory' : 'file');
		}
		for (const key of directories) {
			if (!key.startsWith(prefix)) continue;
			const [child] = key.slice(prefix.length).split('/');
			entries.set(child!, 'directory');
		}
		return [...entries]
			.map(([entry, kind]: [string, DirectoryEntry['kind']]): DirectoryEntry => ({
				name: entry,
				kind,
			}))
			.sort((a: DirectoryEntry, b: DirectoryEntry) => a.name.localeCompare(b.name));
	};

	return {
		name,

		list: (path: string) => defer(() => entriesOf(path)),

		listExisting: (path: string) =>
			defer(() => {
				if (path !== '' && !isDirectory(assertFolderPath(path))) {
					throw new Error(`A pasta "${path}" não existe`);
				}
				return entriesOf(path);
			}),

		exists: (path: string) => defer(() => entryKind(path) !== null),

		entryKind: (path: string) => defer(() => entryKind(path)),

		stat: (path: string) =>
			defer(() => {
				const file: MemoryFile | undefined = find(path);
				return file ? { size: file.bytes.length, lastModified: file.lastModified } : null;
			}),

		readText: (path: string) =>
			defer(() => {
				const file: MemoryFile | undefined = find(path);
				return file ? decodeUtf8(file.bytes, path) : null;
			}),

		readBytes: (path: string, offset: number) =>
			defer(() => {
				if (offset < 0) throw new Error('Offset negativo');
				return find(path)?.bytes.slice(offset) ?? null;
			}),

		writeText: (path: string, content: string) =>
			defer(() => save(path, encoder.encode(content))),

		replaceText: (path: string, expected: string | null, content: string) =>
			defer(() => {
				const file: MemoryFile | undefined = find(path);
				const isUnchanged: boolean =
					expected === null
						? entryKind(path) === null
						: file !== undefined && hasSameBytes(file.bytes, encoder.encode(expected));
				if (!isUnchanged) return false;
				save(path, encoder.encode(content));
				return true;
			}),

		createDirectory: (path: string) =>
			defer(() => {
				const paths: string[] = lineage(path);
				if (paths.some((item: string) => files.has(item))) {
					throw new Error(`Não é possível criar a pasta "${path}"`);
				}
				for (const item of paths) directories.add(item);
			}),

		remove: (path: string) =>
			defer(() => {
				assertFolderPath(path);
				const hasContent: boolean = [...files.keys(), ...directories].some((key: string) =>
					key.startsWith(`${path}/`),
				);
				if (hasContent) throw new Error(`A pasta "${path}" não está vazia`);
				files.delete(path);
				directories.delete(path);
			}),

		appendText(path: string, content: string) {
			const previous: Uint8Array<ArrayBufferLike> = find(path)?.bytes ?? new Uint8Array();
			save(path, new Uint8Array([...previous, ...encoder.encode(content)]));
		},
	};
}
