import { mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readTokens, type TokenRequest } from './tokens';
import { assistantLine, createWorkspace, usage, writeTranscript, type Workspace } from './testing';

let workspace: Workspace;

beforeEach(async (): Promise<void> => {
	workspace = await createWorkspace();
});

afterEach(async (): Promise<void> => {
	await rm(workspace.root, { recursive: true, force: true });
});

function request(path: string, overrides: Partial<TokenRequest> = {}): TokenRequest {
	return {
		path,
		root: workspace.projects,
		includeSidechain: true,
		timeoutMs: 3000,
		...overrides,
	};
}

describe('US-13: soma do transcript', () => {
	it('confere com o total calculado à mão, contando cada message.id uma vez', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', 'agent.jsonl');
		await writeFile(
			path,
			[
				JSON.stringify({ type: 'user', message: { content: 'fale de "usage"' } }),
				assistantLine('m1', usage(3, 1, 0, 1000), true),
				assistantLine('m1', usage(3, 250, 0, 1000), true),
				'{"linha quebrada "usage"',
				'"usage"',
				'',
				JSON.stringify({ type: 'assistant', message: { usage: usage(9, 9, 9, 9) } }),
				JSON.stringify({ type: 'assistant', message: { id: 'm3', usage: null } }),
				assistantLine('m2', usage(5, 100, 1000, 20), true),
				JSON.stringify({
					type: 'assistant',
					message: { id: 'm4', usage: { input_tokens: 2, output_tokens: -1 } },
				}),
			].join('\r\n'),
			'utf8',
		);

		await expect(readTokens(request(path))).resolves.toEqual({
			input: 10,
			output: 350,
			cacheRead: 1000,
			cacheWrite: 1020,
		});
	});

	it('monta linhas partidas entre vários blocos de leitura', async (): Promise<void> => {
		const path: string = join(workspace.projects, 'work', 'grande.jsonl');
		const lines: string[] = Array.from({ length: 2000 }, (_: unknown, index: number): string =>
			assistantLine(`m${index}`, usage(1, 2, 3, 4), false),
		);
		lines.push(JSON.stringify({ type: 'user', message: { content: 'x'.repeat(300_000) } }));
		lines.push(assistantLine('fim', usage(1, 2, 3, 4), false));
		await writeTranscript(path, lines);

		await expect(readTokens(request(path))).resolves.toEqual({
			input: 2001,
			output: 4002,
			cacheRead: 6003,
			cacheWrite: 8004,
		});
	});
});

describe('RN-14: só transcript sob ~/.claude/projects (ADR-017)', () => {
	async function outside(name: string): Promise<string> {
		const path: string = join(workspace.home, name);
		await writeTranscript(path, [assistantLine('m1', usage(1, 1, 1, 1), false)]);
		return path;
	}

	it.each([
		['fora da pasta', async (): Promise<string> => outside('fora.jsonl')],
		[
			'com .. para escapar',
			async (): Promise<string> => {
				await outside('fora.jsonl');
				return [workspace.projects, 'work', '..', '..', '..', 'fora.jsonl'].join(sep);
			},
		],
		[
			'em pasta vizinha com o mesmo prefixo',
			async (): Promise<string> => {
				await mkdir(`${workspace.projects}-x`);
				const path: string = join(`${workspace.projects}-x`, 'a.jsonl');
				await writeTranscript(path, []);
				return path;
			},
		],
		[
			'que não é .jsonl',
			async (): Promise<string> => {
				const path: string = join(workspace.projects, 'work', 'segredo.txt');
				await writeTranscript(path, []);
				return path;
			},
		],
		['relativo', (): Promise<string> => Promise.resolve('work/a.jsonl')],
		['vazio', (): Promise<string> => Promise.resolve('')],
		[
			'que sai por link',
			async (): Promise<string> => {
				const target: string = join(workspace.root, 'alheio');
				await mkdir(target);
				await writeTranscript(join(target, 'a.jsonl'), []);
				await symlink(target, join(workspace.projects, 'link'), 'junction');
				return join(workspace.projects, 'link', 'a.jsonl');
			},
		],
	])('recusa caminho %s', async (_name: string, create: () => Promise<string>) => {
		await expect(readTokens(request(await create()))).rejects.toMatchObject({
			code: 'transcript-refused',
		});
	});
});
