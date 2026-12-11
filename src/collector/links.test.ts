import { link, mkdir, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCollector } from './run';
import { createWorkspace, readLines, type Workspace } from './testing';

const SESSION: string = 's1';
const INPUT: string = JSON.stringify({ session_id: SESSION, reason: 'clear' });
const ORIGINAL: string = 'original\n';

let workspace: Workspace;
let outside: string;

beforeEach(async (): Promise<void> => {
	workspace = await createWorkspace();
	outside = join(workspace.root, 'outside');
	await mkdir(outside);
});

afterEach(async (): Promise<void> => {
	await rm(workspace.root, { recursive: true, force: true });
});

async function run(input: string = INPUT, folder: string = workspace.folder): Promise<void> {
	await runCollector({
		hook: 'SessionEnd',
		readInput: (): Promise<string> => Promise.resolve(input),
		folder,
		home: workspace.home,
	});
}

async function errorLog(): Promise<string> {
	return readFile(join(workspace.folder, 'collector-errors.log'), 'utf8').catch((): string => '');
}

function inFolder(...parts: string[]): string {
	return join(workspace.folder, ...parts);
}

describe('US-12: links que saem da pasta agent-vision (RN-14)', () => {
	it('não grava em events/ que aponta para fora', async (): Promise<void> => {
		await symlink(outside, inFolder('events'), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('SessionEnd link-refused');
	});

	it('não cria o destino de events/ quebrado', async (): Promise<void> => {
		await symlink(join(outside, 'nada'), inFolder('events'), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it('não grava em arquivo de sessão que aponta para fora', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.jsonl');
		await writeFile(target, ORIGINAL, 'utf8');
		await mkdir(inFolder('events'));
		await symlink(target, inFolder('events', `${SESSION}.jsonl`), 'file');

		await run();

		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
		expect(await errorLog()).toContain('link-refused');
	});

	it('não cria o destino de um arquivo de sessão quebrado', async (): Promise<void> => {
		await mkdir(inFolder('events'));
		await symlink(join(outside, 'nada'), inFolder('events', `${SESSION}.jsonl`), 'file');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it('recusa junção no lugar do arquivo de sessão', async (): Promise<void> => {
		await mkdir(inFolder('events'));
		await symlink(outside, inFolder('events', `${SESSION}.jsonl`), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it.each([['{}'], ['x'.repeat(1024 * 1024)]])(
		'não grava em log que aponta para fora',
		async (original: string): Promise<void> => {
			const target: string = join(outside, 'alvo.log');
			await writeFile(target, original, 'utf8');
			await symlink(target, inFolder('collector-errors.log'), 'file');

			await run('não é JSON');

			expect(await readFile(target, 'utf8')).toBe(original);
		},
	);

	it('não cria o destino de um log quebrado', async (): Promise<void> => {
		await symlink(join(outside, 'nada'), inFolder('collector-errors.log'), 'file');

		await run('não é JSON');

		expect(await readdir(outside)).toEqual([]);
	});

	it('não grava em junção no lugar do log', async (): Promise<void> => {
		await symlink(outside, inFolder('collector-errors.log'), 'junction');

		await expect(run('não é JSON')).resolves.toBeUndefined();

		expect(await readdir(outside)).toEqual([]);
	});

	it('não grava nada quando events/ e o log apontam para fora', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.log');
		await writeFile(target, ORIGINAL, 'utf8');
		await symlink(outside, inFolder('events'), 'junction');
		await symlink(target, inFolder('collector-errors.log'), 'file');

		await run();

		expect(await readdir(outside)).toEqual(['alvo.log']);
		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
	});
});

describe('US-12: links legítimos', () => {
	it('grava quando events/ aponta para dentro da pasta agent-vision', async (): Promise<void> => {
		await mkdir(inFolder('stored'));
		await symlink(inFolder('stored'), inFolder('events'), 'junction');

		await run();

		expect(await readLines(inFolder('stored', `${SESSION}.jsonl`))).toHaveLength(1);
		expect(await errorLog()).toBe('');
	});

	it('grava eventos e log quando .claude é um link para fora', async (): Promise<void> => {
		const path: string = dirname(workspace.folder);
		const moved: string = join(outside, 'moved');
		await rename(path, moved);
		await symlink(moved, path, 'junction');

		await run();
		await run('não é JSON');

		expect(await readLines(inFolder('events', `${SESSION}.jsonl`))).toHaveLength(1);
		expect(await errorLog()).toContain('SyntaxError');
		expect(await errorLog()).not.toContain('link-refused');
	});
});

describe('US-12: pasta agent-vision que é link para outro lugar (RN-14)', () => {
	it.each([
		['fora do projeto', (): string => join(outside, 'moved')],
		['no projeto, fora da .claude', (): string => join(workspace.folder, '../../moved')],
		['dentro da .claude', (): string => join(workspace.folder, '../agents')],
	])(
		'não escreve evento nem log com agent-vision %s',
		async (_name: string, destination: () => string): Promise<void> => {
			const moved: string = destination();
			await rename(workspace.folder, moved);
			await symlink(moved, workspace.folder, 'junction');

			await run();
			await run('não é JSON');

			expect(await readdir(moved)).toEqual([]);
		},
	);
});

describe('US-12: alvos que não são arquivo comum (RN-14)', () => {
	it('não grava em arquivo de sessão com mais de um nome', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.jsonl');
		await writeFile(target, ORIGINAL, 'utf8');
		await mkdir(inFolder('events'));
		await link(target, inFolder('events', `${SESSION}.jsonl`));

		await run();

		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
		expect(await errorLog()).toContain('SessionEnd target-refused');
	});

	it.each([['{}'], ['x'.repeat(1024 * 1024)]])(
		'não grava em log com mais de um nome',
		async (original: string): Promise<void> => {
			const target: string = join(outside, 'alvo.log');
			await writeFile(target, original, 'utf8');
			await link(target, inFolder('collector-errors.log'));

			await run('não é JSON');

			expect(await readFile(target, 'utf8')).toBe(original);
		},
	);

	it('recusa pasta no lugar do arquivo de sessão', async (): Promise<void> => {
		await mkdir(inFolder('events', `${SESSION}.jsonl`), { recursive: true });

		await run();

		expect(await errorLog()).toContain('SessionEnd target-refused');
	});
});
