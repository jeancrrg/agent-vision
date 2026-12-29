import { describe, expect, it, vi, type Mock, type MockInstance } from 'vitest';
import { createMemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import type { MemoryProjectFolder } from '../../adapters/fs-memory/memory-project-folder';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';
import { createTeamNames, type TeamNames } from './team-names';

interface Setup {
	folder: MemoryProjectFolder;
	names: TeamNames;
	setTime: (value: number) => void;
}

function setup(files: Record<string, string | Uint8Array> = {}): Setup {
	let current: number = 1000;
	const folder: MemoryProjectFolder = createMemoryProjectFolder('project', files, {
		now: (): Date => new Date(current),
	});
	return {
		folder,
		names: createTeamNames(folder),
		setTime: (value: number): void => {
			current = value;
		},
	};
}

async function namesOf(files: Record<string, string | Uint8Array>): Promise<readonly string[]> {
	return setup(files).names.read();
}

describe('createTeamNames', () => {
	describe('frontmatter', () => {
		it('should use the name from the frontmatter when it is present', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\nname: api-builder\ndescription: x\n---\nbody\n',
			});

			expect(result).toEqual(['api-builder']);
		});

		it.each([
			['single quotes', "name: 'Api Builder'", 'Api Builder'],
			['double quotes', 'name: "Api Builder"', 'Api Builder'],
			['an unbalanced quote', "name: 'Api", "'Api"],
			['a lone quote character', 'name: "', '"'],
		])(
			'should read the name correctly when it uses %s',
			async (_label: string, line: string, expected: string) => {
				const result: readonly string[] = await namesOf({
					'agents/backend.md': `---\n${line}\n---\n`,
				});

				expect(result).toEqual([expected]);
			},
		);

		it('should read the name when the file starts with a byte order mark', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '\uFEFF---\nname: api-builder\n---\n',
			});

			expect(result).toEqual(['api-builder']);
		});

		it('should read the name when the file uses CRLF line endings', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md':
					'---\r\nname: api-builder\r\ndescription: x\r\n---\r\nbody\r\n',
			});

			expect(result).toEqual(['api-builder']);
		});

		it('should use the file name when the name is empty', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\nname:   \n---\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the quoted name is empty', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\nname: ""\n---\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the frontmatter has no name', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\ndescription: x\n---\nbody\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the file has no frontmatter', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': 'name: api-builder\nbody\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the file is empty', async () => {
			const result: readonly string[] = await namesOf({ 'agents/backend.md': '' });

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the closing fence comes before the name', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\ndescription: x\n---\nname: api-builder\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should use the file name when the frontmatter is never closed and has no name', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\ndescription: x\n',
			});

			expect(result).toEqual(['backend']);
		});

		it('should keep the trailing comment in the name when the name line has a comment', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\nname: foo # x\n---\n',
			});

			expect(result).toEqual(['foo # x']);
		});

		it('should list the name twice when two files declare it', async () => {
			const result: readonly string[] = await namesOf({
				'agents/one.md': '---\nname: twin\n---\n',
				'agents/two.md': '---\nname: twin\n---\n',
			});

			expect(result).toEqual(['twin', 'twin']);
		});
	});

	describe('listing', () => {
		it('should return an empty list when the agents folder does not exist', async () => {
			const result: readonly string[] = await namesOf({});

			expect(result).toEqual([]);
		});

		it('should ignore entries that are not markdown files', async () => {
			const result: readonly string[] = await namesOf({
				'agents/backend.md': '---\nname: api-builder\n---\n',
				'agents/notes.txt': '---\nname: other\n---\n',
				'agents/nested/deep.md': '---\nname: deep\n---\n',
			});

			expect(result).toEqual(['api-builder']);
		});

		it('should skip a file that disappears between listing and stat', async () => {
			const { folder, names } = setup({
				'agents/backend.md': '---\nname: api-builder\n---\n',
				'agents/gone.md': '---\nname: gone\n---\n',
			});
			vi.spyOn(folder, 'stat').mockImplementation(
				(path: string): Promise<{ size: number; lastModified: number } | null> =>
					Promise.resolve(
						path === 'agents/gone.md' ? null : { size: 1, lastModified: 1 },
					),
			);

			expect(await names.read()).toEqual(['api-builder']);
		});

		it('should ignore a markdown entry with an invalid name and keep the other names when listing', async () => {
			const { folder } = setup({
				'agents/backend.md': '---\nname: api-builder\n---\n',
				'agents/other.md': 'no frontmatter',
			});
			const stat: Mock<ProjectFolder['stat']> = vi.fn<ProjectFolder['stat']>(
				(path: string): Promise<FileStat | null> => folder.stat(path),
			);
			const readText: Mock<ProjectFolder['readText']> = vi.fn<ProjectFolder['readText']>(
				(path: string): Promise<string | null> => folder.readText(path),
			);
			const names: TeamNames = createTeamNames({
				...folder,
				list: async (path: string): Promise<DirectoryEntry[]> => [
					{ name: 'bad\\name.md', kind: 'file' },
					...(await folder.list(path)),
				],
				stat,
				readText,
			});

			expect(await names.read()).toEqual(['api-builder', 'other']);
			expect(await names.read()).toEqual(['api-builder', 'other']);

			expect(stat.mock.calls.map((call: [string]): string => call[0])).not.toContain(
				'agents/bad\\name.md',
			);
			expect(readText).toHaveBeenCalledTimes(2);
		});

		it('should propagate the error when stat fails for a valid file', async () => {
			const { folder, names } = setup({ 'agents/backend.md': '---\nname: a\n---\n' });
			vi.spyOn(folder, 'stat').mockRejectedValue(new Error('stat failed'));

			await expect(names.read()).rejects.toThrow('stat failed');
		});

		it('should propagate the error when listing the agents folder fails', async () => {
			const { folder, names } = setup();
			vi.spyOn(folder, 'list').mockRejectedValue(new Error('list failed'));

			await expect(names.read()).rejects.toThrow('list failed');
		});
	});

	describe('encoding and errors', () => {
		it('should fall back to the file name when the file is not valid UTF-8', async () => {
			const result: readonly string[] = await namesOf({
				'agents/broken.md': new Uint8Array([0xff, 0xfe, 0x41]),
			});

			expect(result).toEqual(['broken']);
		});

		it('should rethrow when reading the text fails with another error', async () => {
			const { folder, names } = setup({ 'agents/backend.md': '---\nname: a\n---\n' });
			vi.spyOn(folder, 'readText').mockRejectedValue(new Error('read failed'));

			await expect(names.read()).rejects.toThrow('read failed');
		});

		it('should drop the entry when the text cannot be read', async () => {
			const { folder, names, setTime } = setup({
				'agents/backend.md': '---\nname: a\n---\n',
			});
			expect(await names.read()).toEqual(['a']);
			setTime(2000);
			await folder.writeText('agents/backend.md', '---\nname: b\n---\n');
			vi.spyOn(folder, 'readText').mockResolvedValue(null);

			expect(await names.read()).toEqual([]);
		});

		it('should read the name again when the text becomes readable after a failed read', async () => {
			const { folder, names, setTime } = setup({
				'agents/backend.md': '---\nname: a\n---\n',
			});
			await names.read();
			setTime(2000);
			await folder.writeText('agents/backend.md', '---\nname: b\n---\n');
			const spy: MockInstance = vi.spyOn(folder, 'readText').mockResolvedValue(null);
			await names.read();
			spy.mockRestore();

			expect(await names.read()).toEqual(['b']);
		});
	});

	describe('cache', () => {
		it('should not read the file again when lastModified has not changed', async () => {
			const { folder, names } = setup({ 'agents/backend.md': '---\nname: a\n---\n' });
			const spy: MockInstance = vi.spyOn(folder, 'readText');

			await names.read();
			await names.read();

			expect(spy).toHaveBeenCalledTimes(1);
		});

		it('should read the file again when lastModified changed', async () => {
			const { folder, names, setTime } = setup({
				'agents/backend.md': '---\nname: a\n---\n',
			});
			const spy: MockInstance = vi.spyOn(folder, 'readText');
			await names.read();
			setTime(2000);
			await folder.writeText('agents/backend.md', '---\nname: b\n---\n');

			expect(await names.read()).toEqual(['b']);
			expect(spy).toHaveBeenCalledTimes(2);
		});

		it('should keep the cached name when the content changed without a new lastModified', async () => {
			const { folder, names } = setup({ 'agents/backend.md': '---\nname: a\n---\n' });
			await names.read();
			await folder.writeText('agents/backend.md', '---\nname: b\n---\n');

			expect(await names.read()).toEqual(['a']);
		});

		it('should drop the entry when the file disappears', async () => {
			const { folder, names } = setup({ 'agents/backend.md': '---\nname: a\n---\n' });
			const spy: MockInstance = vi.spyOn(folder, 'readText');
			await names.read();
			await folder.remove('agents/backend.md');

			expect(await names.read()).toEqual([]);

			await folder.writeText('agents/backend.md', '---\nname: a\n---\n');

			expect(await names.read()).toEqual(['a']);
			expect(spy).toHaveBeenCalledTimes(2);
		});
	});
});
