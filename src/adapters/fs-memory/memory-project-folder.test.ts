import { describe, expect, it } from 'vitest';
import type { Clock } from '../../ports/clock';
import { createMemoryProjectFolder, type MemoryProjectFolder } from './memory-project-folder';

function manualClock(start: number = 1_000): Clock & { advance(ms: number): void } {
	let time: number = start;
	return { now: () => new Date(time), advance: (ms: number) => void (time += ms) };
}

const decode = (bytes: Uint8Array | null): string | null =>
	bytes ? new TextDecoder().decode(bytes) : null;

describe('US-04: pasta em memória (fs-memory)', () => {
	it('expõe o nome e os arquivos iniciais', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'agents/alpha.md': 'olá',
		});

		expect(folder.name).toBe('demo');
		await expect(folder.readText('agents/alpha.md')).resolves.toBe('olá');
	});

	it('devolve null para arquivo inexistente e para diretório', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'a/b.txt': 'x' });

		await expect(folder.readText('a/c.txt')).resolves.toBeNull();
		await expect(folder.readBytes('a/c.txt', 0)).resolves.toBeNull();
		await expect(folder.stat('a/c.txt')).resolves.toBeNull();
		await expect(folder.stat('a')).resolves.toBeNull();
		await expect(folder.readText('a')).resolves.toBeNull();
	});

	it('lista filhos diretos em ordem, com o tipo; diretório inexistente é vazio', async () => {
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

	it('informa tamanho em bytes e data de modificação pelo relógio injetado', async () => {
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

	it('lê só os bytes novos a partir do offset (RNF09)', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'e.jsonl': '{"a":1}\n',
		});
		const { size } = (await folder.stat('e.jsonl'))!;

		folder.appendText('e.jsonl', '{"a":2}\n');

		expect(decode(await folder.readBytes('e.jsonl', size))).toBe('{"a":2}\n');
		expect(decode(await folder.readBytes('e.jsonl', 999))).toBe('');
		await expect(folder.readBytes('e.jsonl', -1)).rejects.toThrow();
	});

	it('não deixa quem lê alterar o conteúdo guardado', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'a.txt': 'abc' });

		(await folder.readBytes('a.txt', 0))![0] = 0;

		await expect(folder.readText('a.txt')).resolves.toBe('abc');
	});

	it('remove arquivo ou diretório inteiro; remover o que não existe não falha', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', {
			'd/a.txt': '',
			'd/s/b.txt': '',
			'da.txt': '',
		});

		await folder.remove('d');
		await folder.remove('nada');

		await expect(folder.list('')).resolves.toEqual([{ name: 'da.txt', kind: 'file' }]);
	});

	it('recusa caminho que sai da pasta ou é malformado (RNF04)', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo');
		const invalid: string[] = ['../x', 'a/../b', '/etc/x', 'a\\b', 'a//b', './a', 'a/', ''];

		for (const path of invalid) {
			await expect(folder.writeText(path, 'x'), path).rejects.toThrow();
			await expect(folder.remove(path), path).rejects.toThrow();
		}
	});

	it('recusa escrever sobre diretório ou abaixo de um arquivo', async () => {
		const folder: MemoryProjectFolder = createMemoryProjectFolder('demo', { 'd/a.txt': '' });

		await expect(folder.writeText('d', 'x')).rejects.toThrow();
		await expect(folder.writeText('d/a.txt/b', 'x')).rejects.toThrow();
	});
});
