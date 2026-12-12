import { assertFolderPath } from '../../domain/folder-path';
import { InvalidEncodingError } from '../../domain/utf8-text';
import type { DirectoryEntry, FileStat, ProjectFolder } from '../../ports/project-folder';

export interface TeamNames {
	read(): Promise<readonly string[]>;
}

interface CachedName {
	lastModified: number;
	name: string;
}

const AGENTS_FOLDER: string = 'agents';
const MARKDOWN_SUFFIX: string = '.md';
const FRONTMATTER_FENCE: string = '---';
const BYTE_ORDER_MARK: string = '\uFEFF';
const NAME_LINE: RegExp = /^name:\s*(.*)$/;

function unquote(value: string): string {
	const first: string = value.charAt(0);
	const isQuote: boolean = first === '"' || first === "'";
	return isQuote && value.length >= 2 && value.endsWith(first) ? value.slice(1, -1) : value;
}

function frontmatterName(text: string): string | null {
	const content: string = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
	const lines: string[] = content.split(/\r?\n/);
	if (lines[0]?.trim() !== FRONTMATTER_FENCE) return null;
	for (const line of lines.slice(1)) {
		if (line.trim() === FRONTMATTER_FENCE) return null;
		if (!NAME_LINE.test(line)) continue;
		const name: string = unquote(line.replace(NAME_LINE, '$1').trim()).trim();
		return name === '' ? null : name;
	}
	return null;
}

export function createTeamNames(folder: ProjectFolder): TeamNames {
	const cache: Map<string, CachedName> = new Map<string, CachedName>();

	async function nameOf(path: string, fallback: string): Promise<string | null> {
		let text: string | null;
		try {
			text = await folder.readText(path);
		} catch (error) {
			if (error instanceof InvalidEncodingError) return fallback;
			throw error;
		}
		return text === null ? null : (frontmatterName(text) ?? fallback);
	}

	return {
		async read(): Promise<readonly string[]> {
			const entries: DirectoryEntry[] = await folder.list(AGENTS_FOLDER);
			const files: DirectoryEntry[] = entries.filter(
				(entry: DirectoryEntry): boolean =>
					entry.kind === 'file' && entry.name.endsWith(MARKDOWN_SUFFIX),
			);
			const present: Set<string> = new Set<string>();
			const names: string[] = [];
			for (const { name: fileName } of files) {
				let path: string;
				try {
					path = assertFolderPath(`${AGENTS_FOLDER}/${fileName}`);
				} catch {
					continue;
				}
				const stat: FileStat | null = await folder.stat(path);
				if (stat === null) continue;
				present.add(path);
				let cached: CachedName | undefined = cache.get(path);
				if (cached === undefined || cached.lastModified !== stat.lastModified) {
					const name: string | null = await nameOf(
						path,
						fileName.slice(0, -MARKDOWN_SUFFIX.length),
					);
					if (name === null) {
						cache.delete(path);
						present.delete(path);
						continue;
					}
					cached = { lastModified: stat.lastModified, name };
					cache.set(path, cached);
				}
				names.push(cached.name);
			}
			for (const path of [...cache.keys()]) {
				if (!present.has(path)) cache.delete(path);
			}
			return names;
		},
	};
}
