import type { FolderGrant, FolderPicker } from '../../ports/folder-picker';
import { createFsAccessProjectFolder } from './fs-access-project-folder';

const READ_WRITE: FileSystemHandlePermissionDescriptor = { mode: 'readwrite' };

async function isGranted(permission: Promise<PermissionState>): Promise<boolean> {
	try {
		return (await permission) === 'granted';
	} catch (error) {
		const denied: boolean =
			error instanceof DOMException &&
			(error.name === 'NotAllowedError' || error.name === 'SecurityError');
		if (denied) return false;
		throw error;
	}
}

function createGrant(handle: FileSystemDirectoryHandle): FolderGrant {
	return {
		name: handle.name,
		handle,
		isSameFolder: async (other: FolderGrant) =>
			other.handle instanceof FileSystemDirectoryHandle && handle.isSameEntry(other.handle),
		hasAccess: () => isGranted(handle.queryPermission(READ_WRITE)),
		requestAccess: () => isGranted(handle.requestPermission(READ_WRITE)),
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
