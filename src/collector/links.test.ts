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

describe('runCollector links leaving the agent-vision folder', () => {
	it('should not write when events/ points outside', async (): Promise<void> => {
		await symlink(outside, inFolder('events'), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('SessionEnd link-refused');
	});

	it('should not create the destination when the events/ link is broken', async (): Promise<void> => {
		await symlink(join(outside, 'nada'), inFolder('events'), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it('should not write when the session file points outside', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.jsonl');
		await writeFile(target, ORIGINAL, 'utf8');
		await mkdir(inFolder('events'));
		await symlink(target, inFolder('events', `${SESSION}.jsonl`), 'file');

		await run();

		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
		expect(await errorLog()).toContain('link-refused');
	});

	it('should not create the destination when the session file link is broken', async (): Promise<void> => {
		await mkdir(inFolder('events'));
		await symlink(join(outside, 'nada'), inFolder('events', `${SESSION}.jsonl`), 'file');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it('should refuse a junction in place of the session file', async (): Promise<void> => {
		await mkdir(inFolder('events'));
		await symlink(outside, inFolder('events', `${SESSION}.jsonl`), 'junction');

		await run();

		expect(await readdir(outside)).toEqual([]);
		expect(await errorLog()).toContain('link-refused');
	});

	it.each([['{}'], ['x'.repeat(1024 * 1024)]])(
		'should not write when the error log points outside',
		async (original: string): Promise<void> => {
			const target: string = join(outside, 'alvo.log');
			await writeFile(target, original, 'utf8');
			await symlink(target, inFolder('collector-errors.log'), 'file');

			await run('não é JSON');

			expect(await readFile(target, 'utf8')).toBe(original);
		},
	);

	it('should not create the destination when the error log link is broken', async (): Promise<void> => {
		await symlink(join(outside, 'nada'), inFolder('collector-errors.log'), 'file');

		await run('não é JSON');

		expect(await readdir(outside)).toEqual([]);
	});

	it('should resolve without writing outside when a junction replaces the error log', async (): Promise<void> => {
		await symlink(outside, inFolder('collector-errors.log'), 'junction');

		await expect(run('não é JSON')).resolves.toBeUndefined();

		expect(await readdir(outside)).toEqual([]);
	});

	it('should write nothing when both events/ and the error log point outside', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.log');
		await writeFile(target, ORIGINAL, 'utf8');
		await symlink(outside, inFolder('events'), 'junction');
		await symlink(target, inFolder('collector-errors.log'), 'file');

		await run();

		expect(await readdir(outside)).toEqual(['alvo.log']);
		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
	});
});

describe('runCollector legitimate links', () => {
	it('should write when events/ points inside the agent-vision folder', async (): Promise<void> => {
		await mkdir(inFolder('stored'));
		await symlink(inFolder('stored'), inFolder('events'), 'junction');

		await run();

		expect(await readLines(inFolder('stored', `${SESSION}.jsonl`))).toHaveLength(1);
		expect(await errorLog()).toBe('');
	});

	it('should write events and errors when .claude is a link to outside', async (): Promise<void> => {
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

describe('runCollector with the agent-vision folder linked elsewhere', () => {
	it.each([
		['outside the project', (): string => join(outside, 'moved')],
		[
			'inside the project, outside .claude',
			(): string => join(workspace.folder, '../../moved'),
		],
		['inside .claude', (): string => join(workspace.folder, '../agents')],
	])(
		'should write no event or log when agent-vision points %s',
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

describe('runCollector targets that are not plain files', () => {
	it('should not write when the session file has more than one name', async (): Promise<void> => {
		const target: string = join(outside, 'alvo.jsonl');
		await writeFile(target, ORIGINAL, 'utf8');
		await mkdir(inFolder('events'));
		await link(target, inFolder('events', `${SESSION}.jsonl`));

		await run();

		expect(await readFile(target, 'utf8')).toBe(ORIGINAL);
		expect(await errorLog()).toContain('SessionEnd target-refused');
	});

	it.each([['{}'], ['x'.repeat(1024 * 1024)]])(
		'should not write when the error log has more than one name',
		async (original: string): Promise<void> => {
			const target: string = join(outside, 'alvo.log');
			await writeFile(target, original, 'utf8');
			await link(target, inFolder('collector-errors.log'));

			await run('não é JSON');

			expect(await readFile(target, 'utf8')).toBe(original);
		},
	);

	it('should refuse a folder in place of the session file', async (): Promise<void> => {
		await mkdir(inFolder('events', `${SESSION}.jsonl`), { recursive: true });

		await run();

		expect(await errorLog()).toContain('SessionEnd target-refused');
	});
});
