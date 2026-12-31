import {
	FolderMissingError,
	type AccessMode,
	type FolderGrant,
	type FolderPicker,
} from '../../ports/folder-picker';
import { createFsAccessProjectFolder } from './fs-access-project-folder';

function isMissing(error: unknown): boolean {
	return (
		error instanceof DOMException &&
		(error.name === 'NotFoundError' || error.name === 'TypeMismatchError')
	);
}

async function isGranted(permission: Promise<PermissionState>): Promise<boolean> {
	try {
		return (await permission) === 'granted';
	} catch (error) {
		const denied: boolean =
			error instanceof DOMException &&
			(error.name === 'NotAllowedError' || error.name === 'SecurityError');
		if (denied) return false;
		if (isMissing(error)) throw new FolderMissingError();
		throw error;
	}
}

async function isReachable(handle: FileSystemDirectoryHandle): Promise<boolean> {
	try {
		await handle.values().next();
		return true;
	} catch (error) {
		if (isMissing(error)) return false;
		throw error;
	}
}

async function childGrant(
	handle: FileSystemDirectoryHandle,
	name: string,
): Promise<FolderGrant | null> {
	try {
		return createGrant(await handle.getDirectoryHandle(name));
	} catch (error) {
		if (isMissing(error)) return null;
		throw error;
	}
}

function createGrant(handle: FileSystemDirectoryHandle): FolderGrant {
	return {
		name: handle.name,
		handle,
		isSameFolder: async (other: FolderGrant) =>
			other.handle instanceof FileSystemDirectoryHandle && handle.isSameEntry(other.handle),
		hasAccess: (mode: AccessMode) => isGranted(handle.queryPermission({ mode })),
		requestAccess: (mode: AccessMode) => isGranted(handle.requestPermission({ mode })),
		child: (name: string) => childGrant(handle, name),
		isAvailable: () => isReachable(handle),
		open: () => createFsAccessProjectFolder(handle),
	};
}

export function createFsAccessFolderPicker(scope: Window): FolderPicker {
	return {
		async pick(): Promise<FolderGrant | null> {
			try {
				return createGrant(await scope.showDirectoryPicker({ mode: 'read' }));
			} catch (error) {
				if (error instanceof DOMException && error.name === 'AbortError') return null;
				throw error;
			}
		},

		restore: (handle: unknown) =>
			handle instanceof FileSystemDirectoryHandle ? createGrant(handle) : null,
	};
}
