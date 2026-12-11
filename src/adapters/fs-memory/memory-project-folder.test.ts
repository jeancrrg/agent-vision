import { describe, expect, it } from 'vitest';
import type { Clock } from '../../ports/clock';
import { createMemoryProjectFolder, type MemoryProjectFolder } from './memory-project-folder';

function manualClock(start: number = 1_000): Clock & { advance(ms: number): void } {
	let time: number = start;
	return { now: () => new Date(time), advance: (ms: number) => void (time += ms) };
}

const decode = (bytes: Uint8Array | null): string | null =>
	bytes ? new TextDecoder().decode(bytes) : null;

describe('createMemoryProjectFolder', () => {
	it('should expose the name and the initial files', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'agents/alpha.md': 'olá',
		});

		expect(folder.name).toBe('demo');
		await expect(folder.readText('agents/alpha.md')).resolves.toBe('olá');
	});

	it('should return null when the path is a missing file or a directory', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'a/b.txt': 'x' });

		await expect(folder.readText('a/c.txt')).resolves.toBeNull();
		await expect(folder.readBytes('a/c.txt', 0)).resolves.toBeNull();
		await expect(folder.stat('a/c.txt')).resolves.toBeNull();
		await expect(folder.stat('a')).resolves.toBeNull();
		await expect(folder.readText('a')).resolves.toBeNull();
	});

	it('should list direct children in order with their kind and nothing for a missing directory', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'z.txt': '',
			'dir/b.txt': '',
			'dir/sub/c.txt': '',
			'dir/a.txt': '',
		});

		await expect(folder.list('')).resolves.toEqual([
			{ name: 'dir', kind: 'directory' },
			{ name: 'z.txt', kind: 'file' },
		]);
		await expect(folder.list('dir')).resolves.toEqual([
			{ name: 'a.txt', kind: 'file' },
			{ name: 'b.txt', kind: 'file' },
			{ name: 'sub', kind: 'directory' },
		]);
		await expect(folder.list('nada')).resolves.toEqual([]);
	});

	it('should report size in bytes and modification date from the injected clock', async () => {
		const clock: Clock & { advance(ms: number): void } = manualClock();
		const folder: MemoryProjectFolder = createMemoryProjectFolder(
			'demo',
			{ 'a.txt': 'é' },
			clock,
		);
		await expect(folder.stat('a.txt')).resolves.toEqual({ size: 2, lastModified: 1_000 });

		clock.advance(500);
		await folder.writeText('a.txt', 'abc');

		await expect(folder.stat('a.txt')).resolves.toEqual({ size: 3, lastModified: 1_500 });
	});

	it('should read only the new bytes from the offset', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'e.jsonl': '{"a":1}\n',
		});
		const { size } = (await folder.stat('e.jsonl'))!;

		folder.appendText('e.jsonl', '{"a":2}\n');

		expect(decode(await folder.readBytes('e.jsonl', size))).toBe('{"a":2}\n');
		expect(decode(await folder.readBytes('e.jsonl', 999))).toBe('');
		await expect(folder.readBytes('e.jsonl', -1)).rejects.toThrow();
	});

	it('should not let a reader change the stored content', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'a.txt': 'abc' });

		(await folder.readBytes('a.txt', 0))![0] = 0;

		await expect(folder.readText('a.txt')).resolves.toBe('abc');
	});

	it('should remove a file or a whole directory and not fail when the path is missing', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'd/a.txt': '',
			'd/s/b.txt': '',
			'da.txt': '',
		});

		await folder.remove('d');
		await folder.remove('nada');

		await expect(folder.list('')).resolves.toEqual([{ name: 'da.txt', kind: 'file' }]);
	});

	it('should reject a path that escapes the folder or is malformed', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');
		const invalid: string[] = ['../x', 'a/../b', '/etc/x', 'a\\b', 'a//b', './a', 'a/', ''];

		for (const path of invalid) {
			await expect(folder.writeText(path, 'x'), path).rejects.toThrow();
			await expect(folder.remove(path), path).rejects.toThrow();
		}
	});

	it('should reject writing over a directory or below a file', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'd/a.txt': '' });

		await expect(folder.writeText('d', 'x')).rejects.toThrow();
		await expect(folder.writeText('d/a.txt/b', 'x')).rejects.toThrow();
	});
});

describe('createMemoryProjectFolder directory creation', () => {
	it('should create the folder and its parents, listed as directories even when empty', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');

		await folder.createDirectory('agent-vision/events');

		await expect(folder.list('')).resolves.toEqual([
			{ name: 'agent-vision', kind: 'directory' },
		]);
		await expect(folder.list('agent-vision')).resolves.toEqual([
			{ name: 'events', kind: 'directory' },
		]);
		await expect(folder.list('agent-vision/events')).resolves.toEqual([]);
		await expect(folder.stat('agent-vision/events')).resolves.toBeNull();
		await expect(folder.readText('agent-vision/events')).resolves.toBeNull();
	});

	it('should do nothing when the folder already exists', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'd/a.txt': 'x' });

		await folder.createDirectory('d');
		await folder.createDirectory('d');

		await expect(folder.list('')).resolves.toEqual([{ name: 'd', kind: 'directory' }]);
		await expect(folder.list('d')).resolves.toEqual([{ name: 'a.txt', kind: 'file' }]);
	});

	it('should reject and create nothing when a file is in the path', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'd/a.txt': 'x' });

		await expect(folder.createDirectory('d/a.txt')).rejects.toThrow();
		await expect(folder.createDirectory('d/a.txt/sub')).rejects.toThrow();

		await expect(folder.list('d')).resolves.toEqual([{ name: 'a.txt', kind: 'file' }]);
	});

	it('should reject creating a path that escapes the folder or is malformed', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');
		const invalid: string[] = ['../x', 'a/../b', '/etc/x', 'a\\b', 'a//b', './a', 'a/', ''];

		for (const path of invalid) {
			await expect(folder.createDirectory(path), path).rejects.toThrow('Caminho inválido');
		}
		await expect(folder.list('')).resolves.toEqual([]);
	});

	it('should not write a file over an empty folder', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');

		await folder.createDirectory('a/b');

		await expect(folder.writeText('a', 'x')).rejects.toThrow();
		await expect(folder.writeText('a/b', 'x')).rejects.toThrow();
		await folder.writeText('a/b/c.txt', 'x');
		await expect(folder.readText('a/b/c.txt')).resolves.toBe('x');
	});

	it('should also remove empty subfolders and not fail when the path is missing', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');
		await folder.createDirectory('d/s/t');
		await folder.createDirectory('da');

		await folder.remove('nada/aqui');
		await folder.remove('d');

		await expect(folder.list('')).resolves.toEqual([{ name: 'da', kind: 'directory' }]);
		await expect(folder.list('d')).resolves.toEqual([]);
		await expect(folder.writeText('d', 'x')).resolves.toBeUndefined();
	});
});
