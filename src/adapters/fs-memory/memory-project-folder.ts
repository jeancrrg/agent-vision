import type { Clock } from '../../ports/clock';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';

export interface MemoryProjectFolder extends ProjectFolder {
	appendText(path: string, content: string): void;
}

interface MemoryFile {
	bytes: Uint8Array;
	lastModified: number;
}

function assertPath(path: string): string {
	const invalid: boolean = path
		.split('/')
		.some(
			(part: string) => part === '' || part === '.' || part === '..' || part.includes('\\'),
		);
	if (invalid) throw new Error(`Caminho inválido: "${path}"`);
	return path;
}

function lineage(path: string): string[] {
	const parts: string[] = assertPath(path).split('/');
	return parts.map((_: string, i: number) => parts.slice(0, i + 1).join('/'));
}

const defer = <T>(operation: () => T): Promise<T> =>
	new Promise((resolve: (value: T | PromiseLike<T>) => void) => resolve(operation()));

export function createMemoryProjectFolder(
	name: string,
	initial: Record<string, string> = {},
	clock: Clock = { now: () => new Date() },
): MemoryProjectFolder {
	const files: Map<string, MemoryFile> = new Map<string, MemoryFile>();
	const directories: Set<string> = new Set<string>();
	const encoder: TextEncoder = new TextEncoder();
	const decoder: TextDecoder = new TextDecoder();

	const isDirectory = (path: string): boolean =>
		directories.has(path) ||
		[...files.keys()].some((key: string) => key.startsWith(`${path}/`));
	const find = (path: string): MemoryFile | undefined => files.get(assertPath(path));

	function save(path: string, bytes: Uint8Array): void {
		const underFile: boolean = lineage(path)
			.slice(0, -1)
			.some((parent: string) => files.has(parent));
		if (underFile || isDirectory(path)) throw new Error(`Não é possível gravar em "${path}"`);
		files.set(path, { bytes, lastModified: clock.now().getTime() });
	}

	for (const [path, content] of Object.entries(initial)) save(path, encoder.encode(content));

	return {
		name,

		list: (path: string) =>
			defer(() => {
				const prefix: string = path === '' ? '' : `${assertPath(path)}/`;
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
			}),

		stat: (path: string) =>
			defer(() => {
				const file: MemoryFile | undefined = find(path);
				return file ? { size: file.bytes.length, lastModified: file.lastModified } : null;
			}),

		readText: (path: string) =>
			defer(() => {
				const file: MemoryFile | undefined = find(path);
				return file ? decoder.decode(file.bytes) : null;
			}),

		readBytes: (path: string, offset: number) =>
			defer(() => {
				if (offset < 0) throw new Error('Offset negativo');
				return find(path)?.bytes.slice(offset) ?? null;
			}),

		writeText: (path: string, content: string) =>
			defer(() => save(path, encoder.encode(content))),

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
				assertPath(path);
				const isTarget = (key: string): boolean =>
					key === path || key.startsWith(`${path}/`);
				for (const key of files.keys()) {
					if (isTarget(key)) files.delete(key);
				}
				for (const key of directories) {
					if (isTarget(key)) directories.delete(key);
				}
			}),

		appendText(path: string, content: string) {
			const previous: Uint8Array<ArrayBufferLike> = find(path)?.bytes ?? new Uint8Array();
			save(path, new Uint8Array([...previous, ...encoder.encode(content)]));
		},
	};
}
