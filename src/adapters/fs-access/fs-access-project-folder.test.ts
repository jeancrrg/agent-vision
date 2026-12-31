import { describe, expect, it } from 'vitest';
import { InvalidEncodingError } from '../../domain/utf8-text';
import type { ProjectFolder } from '../../ports/project-folder';
import { createFsAccessProjectFolder } from './fs-access-project-folder';

interface FakeOptions {
	create?: boolean;
	recursive?: boolean;
}

interface Disk {
	calls: string[];
	opened: string[];
	failWrite: boolean;
	aborted: number;
	duringWrite?: () => void;
}

const missing = (): DOMException => new DOMException('ausente', 'NotFoundError');
const mismatch = (): DOMException => new DOMException('tipo errado', 'TypeMismatchError');
const denied = (): DOMException => new DOMException('sem permissão', 'NotAllowedError');

class FakeFile {
	readonly kind: FileSystemHandleKind = 'file';
	bytes: Uint8Array<ArrayBuffer> = new Uint8Array();

	constructor(
		readonly name: string,
		private readonly disk: Disk,
	) {}

	getFile(): Promise<unknown> {
		this.disk.opened.push(this.name);
		const bytes: Uint8Array<ArrayBuffer> = this.bytes;
		return Promise.resolve({
			size: bytes.length,
			lastModified: 1_000,
			arrayBuffer: () => Promise.resolve(bytes.slice().buffer),
			slice: (offset: number) => ({
				arrayBuffer: () => Promise.resolve(bytes.slice(offset).buffer),
			}),
		});
	}

	createWritable(): Promise<unknown> {
		let pending: Uint8Array<ArrayBuffer> = new Uint8Array();
		return Promise.resolve({
			write: (content: string): Promise<void> => {
				if (this.disk.failWrite) return Promise.reject(new Error('disco cheio'));
				pending = new Uint8Array(new TextEncoder().encode(content));
				this.disk.duringWrite?.();
				return Promise.resolve();
			},
			close: (): Promise<void> => {
				this.bytes = pending;
				return Promise.resolve();
			},
			abort: (): Promise<void> => {
				this.disk.aborted += 1;
				return Promise.resolve();
			},
		});
	}
}

class FakeDirectory {
	readonly kind: FileSystemHandleKind = 'directory';
	readonly children: Map<string, FakeDirectory | FakeFile> = new Map<
		string,
		FakeDirectory | FakeFile
	>();

	constructor(
		readonly name: string,
		readonly disk: Disk,
	) {}

	async getDirectoryHandle(name: string, options: FakeOptions = {}): Promise<FakeDirectory> {
		this.disk.calls.push(`directory:${name}`);
		await Promise.resolve();
		const child: FakeDirectory | FakeFile | undefined = this.children.get(name);
		if (child instanceof FakeDirectory) return child;
		if (child) throw mismatch();
		if (!options.create) throw missing();
		const created: FakeDirectory = new FakeDirectory(name, this.disk);
		this.children.set(name, created);
		return created;
	}

	async getFileHandle(name: string, options: FakeOptions = {}): Promise<FakeFile> {
		this.disk.calls.push(`file:${name}`);
		await Promise.resolve();
		const child: FakeDirectory | FakeFile | undefined = this.children.get(name);
		if (child instanceof FakeFile) return child;
		if (child) throw mismatch();
		if (!options.create) throw missing();
		const created: FakeFile = new FakeFile(name, this.disk);
		this.children.set(name, created);
		return created;
	}

	async removeEntry(name: string, options: FakeOptions = {}): Promise<void> {
		this.disk.calls.push(`remove:${name}`);
		await Promise.resolve();
		const child: FakeDirectory | FakeFile | undefined = this.children.get(name);
		if (!child) throw missing();
		if (child instanceof FakeDirectory && child.children.size > 0 && !options.recursive) {
			throw new DOMException('não vazia', 'InvalidModificationError');
		}
		this.children.delete(name);
	}

	async *values(): AsyncGenerator<FakeDirectory | FakeFile> {
		this.disk.calls.push(`values:${this.name}`);
		await Promise.resolve();
		yield* [...this.children.values()].reverse();
	}
}

interface Fake {
	disk: Disk;
	root: FakeDirectory;
	folder: ProjectFolder;
}

function fake(): Fake {
	const disk: Disk = { calls: [], opened: [], failWrite: false, aborted: 0 };
	const root: FakeDirectory = new FakeDirectory('.claude', disk);
	const folder: ProjectFolder = createFsAccessProjectFolder(
		root as unknown as FileSystemDirectoryHandle,
	);
	return { disk, root, folder };
}

function put(root: FakeDirectory, name: string, bytes: number[]): void {
	const file: FakeFile = new FakeFile(name, root.disk);
	file.bytes = new Uint8Array(bytes);
	root.children.set(name, file);
}

const ESCAPING: string[] = [
	'../x',
	'..',
	'a/../../x',
	'/etc/passwd',
	'/a',
	'C:\\x',
	'a\\..\\b',
	'./a',
	'a//b',
	'a/',
];

describe('createFsAccessProjectFolder', () => {
	it('should expose the name of the chosen folder', () => {
		expect(fake().folder.name).toBe('.claude');
	});

	it('should write text creating the parent folders and read it back', async () => {
		const { folder }: Fake = fake();

		await folder.writeText('agent-vision/events/a.jsonl', 'olá\n');

		await expect(folder.readText('agent-vision/events/a.jsonl')).resolves.toBe('olá\n');
		await expect(folder.stat('agent-vision/events/a.jsonl')).resolves.toMatchObject({
			size: 5,
		});
		const bytes: Uint8Array | null = await folder.readBytes('agent-vision/events/a.jsonl', 4);
		expect([...bytes!]).toEqual([10]);
	});

	it('should list direct children sorted by name with their kind', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('z.md', '');
		await folder.writeText('a.md', '');
		await folder.createDirectory('m');

		await expect(folder.list('')).resolves.toEqual([
			{ name: 'a.md', kind: 'file' },
			{ name: 'm', kind: 'directory' },
			{ name: 'z.md', kind: 'file' },
		]);
	});

	it('should return empty results when the path is missing', async () => {
		const { folder }: Fake = fake();

		await expect(folder.list('agents')).resolves.toEqual([]);
		await expect(folder.exists('agents')).resolves.toBe(false);
		await expect(folder.exists('a/b/c')).resolves.toBe(false);
		await expect(folder.readText('agents/x.md')).resolves.toBeNull();
		await expect(folder.readBytes('x', 0)).resolves.toBeNull();
		await expect(folder.stat('a/b/c')).resolves.toBeNull();
		await expect(folder.remove('a/b')).resolves.toBeUndefined();
	});

	it('should return null when a folder is read as a file', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('d/a.txt', 'x');

		await expect(folder.readText('d')).resolves.toBeNull();
		await expect(folder.readText('d/a.txt/b')).resolves.toBeNull();
		await expect(folder.list('d/a.txt')).resolves.toEqual([]);
	});

	it('should report that a file or a folder exists without opening or listing it', async () => {
		const { disk, root, folder }: Fake = fake();
		put(root, 'history.jsonl', [0xff]);
		await folder.createDirectory('projects/sub');
		disk.calls = [];

		await expect(folder.exists('history.jsonl')).resolves.toBe(true);
		await expect(folder.exists('projects')).resolves.toBe(true);
		await expect(folder.exists('projects/sub')).resolves.toBe(true);
		await expect(folder.exists('.credentials.json')).resolves.toBe(false);
		await expect(folder.exists('history.jsonl/x')).resolves.toBe(false);

		expect(disk.opened).toEqual([]);
		expect(disk.calls.filter((call: string) => call.startsWith('values:'))).toEqual([]);
	});

	it.each<['getFileHandle' | 'getDirectoryHandle', string]>([
		['getFileHandle', 'projects'],
		['getDirectoryHandle', 'a/b'],
	])(
		'should reject the existence check when %s is not allowed',
		async (method: 'getFileHandle' | 'getDirectoryHandle', path: string) => {
			const { root, folder }: Fake = fake();
			Object.assign(root, { [method]: () => Promise.reject(denied()) });

			await expect(folder.exists(path)).rejects.toThrow('sem permissão');
		},
	);

	it('should write back the same bytes when a file with byte order mark is rewritten', async () => {
		const { root, folder }: Fake = fake();
		const bytes: number[] = [0xef, 0xbb, 0xbf, 0x7b, 0x7d, 0x0d, 0x0a];
		put(root, 'settings.json', bytes);

		const text: string | null = await folder.readText('settings.json');
		await folder.writeText('settings.json', text!);

		expect(text).toBe('\uFEFF{}\r\n');
		expect([...(await folder.readBytes('settings.json', 0))!]).toEqual(bytes);
	});

	it('should throw InvalidEncodingError naming the path when the file is not UTF-8', async () => {
		const { root, folder }: Fake = fake();
		put(root, 'settings.json', [0x7b, 0xe9, 0x7d]);

		await expect(folder.readText('settings.json')).rejects.toBeInstanceOf(InvalidEncodingError);
		await expect(folder.readText('settings.json')).rejects.toMatchObject({
			path: 'settings.json',
		});
		await expect(folder.readBytes('settings.json', 0)).resolves.toHaveLength(3);
	});

	it('should reject and keep the content when the folder to remove is not empty', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('d/sub/a.txt', 'x');

		await expect(folder.remove('d')).rejects.toThrow('não vazia');

		await expect(folder.readText('d/sub/a.txt')).resolves.toBe('x');
	});

	it('should remove a file and then each folder when they are already empty', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('d/sub/a.txt', 'x');

		await folder.remove('d/sub/a.txt');
		await folder.remove('d/sub');
		await folder.remove('d');

		await expect(folder.list('')).resolves.toEqual([]);
	});

	it('should reject a negative offset', async () => {
		await expect(fake().folder.readBytes('a', -1)).rejects.toThrow('Offset negativo');
	});

	it.each(ESCAPING)(
		'should reject every operation without touching a handle when the path is "%s"',
		async (path: string) => {
			const { disk, folder }: Fake = fake();
			const operations: (() => Promise<unknown>)[] = [
				() => folder.list(path),
				() => folder.listExisting(path),
				() => folder.exists(path),
				() => folder.stat(path),
				() => folder.readText(path),
				() => folder.readBytes(path, 0),
				() => folder.writeText(path, 'x'),
				() => folder.createDirectory(path),
				() => folder.remove(path),
			];

			for (const operation of operations) {
				await expect(operation()).rejects.toThrow('Caminho inválido');
			}

			expect(disk.calls).toEqual([]);
		},
	);

	it('should abort and keep the previous content when writing fails', async () => {
		const { disk, folder }: Fake = fake();
		await folder.writeText('settings.json', 'antes');
		disk.failWrite = true;

		await expect(folder.writeText('settings.json', 'depois')).rejects.toThrow('disco cheio');

		expect(disk.aborted).toBe(1);
		await expect(folder.readText('settings.json')).resolves.toBe('antes');
	});

	it('should propagate errors other than a missing entry', async () => {
		const { root, folder }: Fake = fake();
		root.getDirectoryHandle = () => Promise.reject(denied());

		await expect(folder.list('agents')).rejects.toThrow('sem permissão');
		await expect(folder.readText('agents/a.md')).rejects.toThrow('sem permissão');
	});
});

describe('createFsAccessProjectFolder listExisting', () => {
	it('should list the entries in name order', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('d/b.txt', 'x');
		await folder.writeText('d/a.txt', 'x');

		await expect(folder.listExisting('d')).resolves.toEqual([
			{ name: 'a.txt', kind: 'file' },
			{ name: 'b.txt', kind: 'file' },
		]);
	});

	it('should return an empty list for an empty folder', async () => {
		const { folder }: Fake = fake();
		await folder.createDirectory('d');

		await expect(folder.listExisting('d')).resolves.toEqual([]);
		await expect(folder.listExisting('')).resolves.toHaveLength(1);
	});

	it.each<[string, string, string]>([
		['a missing folder', 'nada', 'ausente'],
		['a file', 'a.txt', 'tipo errado'],
	])(
		'should reject %s while list returns nothing',
		async (_name: string, path: string, message: string) => {
			const { folder }: Fake = fake();
			await folder.writeText('a.txt', 'x');

			await expect(folder.listExisting(path)).rejects.toThrow(message);
			await expect(folder.list(path)).resolves.toEqual([]);
		},
	);
});

function overwrite(root: FakeDirectory, name: string, text: string): void {
	(root.children.get(name) as FakeFile).bytes = new TextEncoder().encode(text);
}

describe('createFsAccessProjectFolder replaceText', () => {
	it('should write the new content when the file did not change', async () => {
		const { disk, folder }: Fake = fake();
		await folder.writeText('settings.json', 'antes');

		await expect(folder.replaceText('settings.json', 'antes', 'depois')).resolves.toBe(true);

		await expect(folder.readText('settings.json')).resolves.toBe('depois');
		expect(disk.aborted).toBe(0);
	});

	it.each<[string, string]>([
		['has another size', 'mudou por fora'],
		['has the same size', 'ANTES'],
	])(
		'should not overwrite the file when its content %s during the write',
		async (_name: string, newer: string) => {
			const { disk, root, folder }: Fake = fake();
			await folder.writeText('settings.json', 'antes');
			disk.duringWrite = () => overwrite(root, 'settings.json', newer);

			await expect(folder.replaceText('settings.json', 'antes', 'depois')).resolves.toBe(
				false,
			);

			await expect(folder.readText('settings.json')).resolves.toBe(newer);
			expect(disk.aborted).toBe(1);
		},
	);

	it('should not write when the file disappears during the write', async () => {
		const { disk, root, folder }: Fake = fake();
		await folder.writeText('settings.json', 'antes');
		const file: FakeFile = root.children.get('settings.json') as FakeFile;
		disk.duringWrite = () => {
			file.getFile = () => Promise.reject(missing());
		};

		await expect(folder.replaceText('settings.json', 'antes', 'depois')).resolves.toBe(false);

		expect(new TextDecoder().decode(file.bytes)).toBe('antes');
		expect(disk.aborted).toBe(1);
	});

	it('should create the file and its folders when none was expected', async () => {
		const { folder }: Fake = fake();

		await expect(folder.replaceText('a/b.json', null, 'novo')).resolves.toBe(true);

		await expect(folder.readText('a/b.json')).resolves.toBe('novo');
	});

	it('should keep the existing file when none was expected', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('settings.json', 'antes');

		await expect(folder.replaceText('settings.json', null, 'depois')).resolves.toBe(false);

		await expect(folder.readText('settings.json')).resolves.toBe('antes');
	});

	it('should keep an existing empty file when none was expected', async () => {
		const { folder }: Fake = fake();
		await folder.writeText('settings.json', '');

		await expect(folder.replaceText('settings.json', null, 'depois')).resolves.toBe(false);

		await expect(folder.readText('settings.json')).resolves.toBe('');
	});

	it('should keep the content that appears while a new file is being written', async () => {
		const { disk, root, folder }: Fake = fake();
		disk.duringWrite = () => overwrite(root, 'settings.json', 'de outro');

		await expect(folder.replaceText('settings.json', null, 'novo')).resolves.toBe(false);

		await expect(folder.readText('settings.json')).resolves.toBe('de outro');
	});

	it.each<[string, string]>([
		['folder', 'nada/settings.json'],
		['file', 'settings.json'],
	])(
		'should create nothing when the expected %s is missing',
		async (_name: string, path: string) => {
			const { root, folder }: Fake = fake();

			await expect(folder.replaceText(path, 'antes', 'depois')).resolves.toBe(false);

			expect(root.children.size).toBe(0);
		},
	);

	it('should abort and keep the previous content when the write fails', async () => {
		const { disk, folder }: Fake = fake();
		await folder.writeText('settings.json', 'antes');
		disk.failWrite = true;

		await expect(folder.replaceText('settings.json', 'antes', 'depois')).rejects.toThrow(
			'disco cheio',
		);

		await expect(folder.readText('settings.json')).resolves.toBe('antes');
		expect(disk.aborted).toBe(1);
	});

	it('should remove the empty file it created when the write fails', async () => {
		const { disk, root, folder }: Fake = fake();
		disk.failWrite = true;

		await expect(folder.replaceText('settings.json', null, 'novo')).rejects.toThrow(
			'disco cheio',
		);

		expect(root.children.size).toBe(0);
	});

	it('should report the write failure when the empty file cannot be removed', async () => {
		const { disk, root, folder }: Fake = fake();
		disk.failWrite = true;
		root.removeEntry = () => Promise.reject(denied());

		await expect(folder.replaceText('settings.json', null, 'novo')).rejects.toThrow(
			'disco cheio',
		);
	});
});
