import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Workspace {
	root: string;
	folder: string;
	home: string;
	projects: string;
}

export interface UsageSample {
	input_tokens: number;
	output_tokens: number;
	cache_read_input_tokens: number;
	cache_creation_input_tokens: number;
}

export async function createWorkspace(): Promise<Workspace> {
	const root: string = await mkdtemp(join(tmpdir(), 'agent-vision-'));
	const folder: string = join(root, 'project', '.claude', 'agent-vision');
	const home: string = join(root, 'home');
	const projects: string = join(home, '.claude', 'projects');
	await mkdir(folder, { recursive: true });
	await mkdir(join(projects, 'work'), { recursive: true });
	return { root, folder, home, projects };
}

export function usage(
	input: number,
	output: number,
	cacheRead: number,
	cacheWrite: number,
): UsageSample {
	return {
		input_tokens: input,
		output_tokens: output,
		cache_read_input_tokens: cacheRead,
		cache_creation_input_tokens: cacheWrite,
	};
}

export function assistantLine(id: string, sample: UsageSample, isSidechain: boolean): string {
	return JSON.stringify({
		type: 'assistant',
		isSidechain,
		message: {
			id,
			role: 'assistant',
			content: [{ type: 'text', text: 'SEGREDO-DO-TRANSCRIPT' }],
			usage: sample,
		},
	});
}

export async function writeTranscript(path: string, lines: string[]): Promise<void> {
	await writeFile(path, `${lines.join('\n')}\n`, 'utf8');
}

export async function readLines(path: string): Promise<Record<string, unknown>[]> {
	const text: string = await readFile(path, 'utf8');
	return text
		.split('\n')
		.filter((line: string): boolean => line !== '')
		.map((line: string): Record<string, unknown> => {
			const value: Record<string, unknown> = JSON.parse(line) as Record<string, unknown>;
			return value;
		});
}
