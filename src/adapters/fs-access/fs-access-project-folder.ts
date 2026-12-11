import { assertFolderPath } from '../../domain/folder-path';
import { decodeUtf8 } from '../../domain/utf8-text';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';

interface Location {
	parents: string[];
	name: string;
}

const isDomError = (error: unknown, name: string): boolean =>
	error instanceof DOMException && error.name === name;

const isMissing = (error: unknown): boolean =>
	isDomError(error, 'NotFoundError') || isDomError(error, 'TypeMismatchError');

async function absorbMissing<T>(operation: () => Promise<T>): Promise<T | null> {
	try {
		return await operation();
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
}

function locate(path: string): Location {
	const parents: string[] = assertFolderPath(path).split('/');
	const name: string = parents.pop() ?? '';
	return { parents, name };
}

export function createFsAccessProjectFolder(handle: FileSystemDirectoryHandle): ProjectFolder {
	async function directoryAt(
		parts: string[],
		create: boolean = false,
	): Promise<FileSystemDirectoryHandle> {
		let directory: FileSystemDirectoryHandle = handle;
		for (const part of parts) {
			directory = await directory.getDirectoryHandle(part, { create });
		}
		return directory;
	}

	async function fileAt(path: string): Promise<File | null> {
		const { parents, name }: Location = locate(path);
		return absorbMissing(async () => {
			const directory: FileSystemDirectoryHandle = await directoryAt(parents);
			const file: FileSystemFileHandle = await directory.getFileHandle(name);
			return file.getFile();
		});
	}

	return {
		name: handle.name,

		async list(path: string): Promise<DirectoryEntry[]> {
			const parts: string[] = path === '' ? [] : assertFolderPath(path).split('/');
			const entries: DirectoryEntry[] | null = await absorbMissing(async () => {
				const directory: FileSystemDirectoryHandle = await directoryAt(parts);
				const found: DirectoryEntry[] = [];
				for await (const { name, kind } of directory.values()) {
					found.push({ name, kind });
				}
				return found;
			});
			return (entries ?? []).sort((a: DirectoryEntry, b: DirectoryEntry) =>
				a.name.localeCompare(b.name),
			);
		},

		async exists(path: string): Promise<boolean> {
			const { parents, name }: Location = locate(path);
			const directory: FileSystemDirectoryHandle | null = await absorbMissing(() =>
				directoryAt(parents),
			);
			if (!directory) return false;
			try {
				await directory.getFileHandle(name);
				return true;
			} catch (error) {
				if (isDomError(error, 'TypeMismatchError')) return true;
				if (isDomError(error, 'NotFoundError')) return false;
				throw error;
			}
		},

		async stat(path: string): Promise<FileStat | null> {
			const file: File | null = await fileAt(path);
			return file ? { size: file.size, lastModified: file.lastModified } : null;
		},

		async readText(path: string): Promise<string | null> {
			const file: File | null = await fileAt(path);
			return file ? decodeUtf8(new Uint8Array(await file.arrayBuffer()), path) : null;
		},

		async readBytes(path: string, offset: number): Promise<Uint8Array | null> {
			if (offset < 0) throw new Error('Offset negativo');
			const file: File | null = await fileAt(path);
			return file ? new Uint8Array(await file.slice(offset).arrayBuffer()) : null;
		},

		async writeText(path: string, content: string): Promise<void> {
			const { parents, name }: Location = locate(path);
			const directory: FileSystemDirectoryHandle = await directoryAt(parents, true);
			const file: FileSystemFileHandle = await directory.getFileHandle(name, {
				create: true,
			});
			const writable: FileSystemWritableFileStream = await file.createWritable();
			try {
				await writable.write(content);
				await writable.close();
			} catch (error) {
				await writable.abort().catch((): undefined => undefined);
				throw error;
			}
		},

		async createDirectory(path: string): Promise<void> {
			await directoryAt(assertFolderPath(path).split('/'), true);
		},

		async remove(path: string): Promise<void> {
			const { parents, name }: Location = locate(path);
			await absorbMissing(async () => {
				const directory: FileSystemDirectoryHandle = await directoryAt(parents);
				await directory.removeEntry(name, { recursive: true });
			});
		},
	};
}
