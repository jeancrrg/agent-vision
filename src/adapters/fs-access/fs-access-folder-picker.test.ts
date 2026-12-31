import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
	FolderMissingError,
	type AccessMode,
	type FolderGrant,
	type FolderPicker,
} from '../../ports/folder-picker';
import { createFsAccessFolderPicker } from './fs-access-folder-picker';

class FakeHandle {
	queryPermission: Mock<(descriptor: unknown) => Promise<string>> = vi.fn(() =>
		Promise.resolve('prompt'),
	);
	requestPermission: Mock<(descriptor: unknown) => Promise<string>> = vi.fn(() =>
		Promise.resolve('granted'),
	);

	constructor(
		readonly name: string,
		readonly entry: string = name,
	) {}

	next: Mock<() => Promise<IteratorResult<unknown>>> = vi.fn(() =>
		Promise.resolve({ done: false, value: 'agents' }),
	);

	values(): { next(): Promise<IteratorResult<unknown>> } {
		return { next: this.next };
	}

	isSameEntry(other: FakeHandle): Promise<boolean> {
		return Promise.resolve(other.entry === this.entry);
	}
}

type Show = (options: unknown) => Promise<FakeHandle>;

const pickerWith = (show: Show): FolderPicker =>
	createFsAccessFolderPicker({ showDirectoryPicker: show } as unknown as Window);

const grantFor = (handle: FakeHandle): FolderGrant =>
	pickerWith(() => Promise.resolve(handle)).restore(handle)!;

beforeEach(() => {
	vi.stubGlobal('FileSystemDirectoryHandle', FakeHandle);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('createFsAccessFolderPicker', () => {
	it('should open the picker for reading only and expose the name and handle', async () => {
		const handle: FakeHandle = new FakeHandle('.claude');
		const show: Mock<Show> = vi.fn<Show>(() => Promise.resolve(handle));

		const grant: FolderGrant | null = await pickerWith(show).pick();

		expect(show).toHaveBeenCalledExactlyOnceWith({ mode: 'read' });
		expect(grant?.name).toBe('.claude');
		expect(grant?.handle).toBe(handle);
		expect(handle.requestPermission).not.toHaveBeenCalled();
		expect(handle.queryPermission).not.toHaveBeenCalled();
	});

	it('should return null when the picker is cancelled', async () => {
		const picker: FolderPicker = pickerWith(() =>
			Promise.reject(new DOMException('cancelado', 'AbortError')),
		);

		await expect(picker.pick()).resolves.toBeNull();
	});

	it('should propagate other picker failures', async () => {
		const picker: FolderPicker = pickerWith(() =>
			Promise.reject(new DOMException('bloqueado', 'SecurityError')),
		);

		await expect(picker.pick()).rejects.toThrow('bloqueado');
	});

	it.each([[null], [undefined], ['texto'], [{}], [{ name: '.claude' }]])(
		'should not restore a stored value that is not a folder handle: %j',
		(value: unknown) => {
			expect(pickerWith(vi.fn<Show>()).restore(value)).toBeNull();
		},
	);

	it.each<AccessMode>(['read', 'readwrite'])(
		'should query and request %s access',
		async (mode: AccessMode) => {
			const handle: FakeHandle = new FakeHandle('.claude');
			const grant: FolderGrant = grantFor(handle);

			await expect(grant.hasAccess(mode)).resolves.toBe(false);
			await expect(grant.requestAccess(mode)).resolves.toBe(true);

			expect(handle.queryPermission).toHaveBeenCalledExactlyOnceWith({ mode });
			expect(handle.requestPermission).toHaveBeenCalledExactlyOnceWith({ mode });
		},
	);

	it.each(['NotAllowedError', 'SecurityError'])(
		'should treat %s as access denied',
		async (name: string) => {
			const handle: FakeHandle = new FakeHandle('.claude');
			handle.requestPermission.mockRejectedValue(new DOMException('não', name));

			await expect(grantFor(handle).requestAccess('read')).resolves.toBe(false);
		},
	);

	it('should propagate an unexpected permission failure', async () => {
		const handle: FakeHandle = new FakeHandle('.claude');
		handle.requestPermission.mockRejectedValue(new Error('inesperado'));

		await expect(grantFor(handle).requestAccess('read')).rejects.toThrow('inesperado');
	});

	it('should compare folders by entry and not by name', async () => {
		const grant: FolderGrant = grantFor(new FakeHandle('.claude', 'um'));

		await expect(grant.isSameFolder(grantFor(new FakeHandle('.claude', 'um')))).resolves.toBe(
			true,
		);
		await expect(grant.isSameFolder(grantFor(new FakeHandle('.claude', 'dois')))).resolves.toBe(
			false,
		);
		await expect(grant.isSameFolder({ ...grant, handle: 'outro' })).resolves.toBe(false);
	});

	it.each([
		['has entries', { done: false, value: 'agents' }],
		['is empty', { done: true, value: undefined }],
	])(
		'should report the folder as available after a single step when it %s',
		async (_case: string, result: IteratorResult<unknown>) => {
			const handle: FakeHandle = new FakeHandle('.claude');
			handle.next.mockResolvedValue(result);

			await expect(grantFor(handle).isAvailable()).resolves.toBe(true);

			expect(handle.next).toHaveBeenCalledOnce();
		},
	);

	it.each(['NotFoundError', 'TypeMismatchError'])(
		'should report the folder as unavailable when listing fails with %s',
		async (name: string) => {
			const handle: FakeHandle = new FakeHandle('.claude');
			handle.next.mockRejectedValue(new DOMException('sumiu', name));

			await expect(grantFor(handle).isAvailable()).resolves.toBe(false);
		},
	);

	it('should propagate an unexpected listing failure', async () => {
		const handle: FakeHandle = new FakeHandle('.claude');
		handle.next.mockRejectedValue(new DOMException('travado', 'NotReadableError'));

		await expect(grantFor(handle).isAvailable()).rejects.toThrow('travado');
	});

	it.each(['NotFoundError', 'TypeMismatchError'])(
		'should report a missing folder when a permission call fails with %s',
		async (name: string) => {
			const handle: FakeHandle = new FakeHandle('.claude');
			handle.queryPermission.mockRejectedValue(new DOMException('sumiu', name));
			handle.requestPermission.mockRejectedValue(new DOMException('sumiu', name));

			await expect(grantFor(handle).hasAccess('read')).rejects.toBeInstanceOf(
				FolderMissingError,
			);
			await expect(grantFor(handle).requestAccess('read')).rejects.toBeInstanceOf(
				FolderMissingError,
			);
		},
	);

	it.each(['NotFoundError', 'TypeMismatchError'])(
		'should return no child grant when the child lookup fails with %s',
		async (name: string) => {
			const handle: FakeHandle = new FakeHandle('loja');
			Object.assign(handle, {
				getDirectoryHandle: () => Promise.reject(new DOMException('sumiu', name)),
			});

			await expect(grantFor(handle).child('agent-vision')).resolves.toBeNull();
		},
	);

	it('should grant a child folder when it exists', async () => {
		const handle: FakeHandle = new FakeHandle('loja');
		Object.assign(handle, {
			getDirectoryHandle: (name: string) => Promise.resolve(new FakeHandle(name)),
		});

		const child: FolderGrant | null = await grantFor(handle).child('agent-vision');

		expect(child?.name).toBe('agent-vision');
	});

	it('should open a project folder named after the handle', () => {
		expect(grantFor(new FakeHandle('.claude')).open().name).toBe('.claude');
	});
});
