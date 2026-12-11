import type { Stats } from 'node:fs';
import { lstat, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

export function isInside(root: string, target: string): boolean {
	const rest: string = relative(root, target);
	return rest !== '' && rest !== '..' && !rest.startsWith(`..${sep}`) && !isAbsolute(rest);
}

export async function resolveRoot(folder: string): Promise<string | null> {
	const real: string = await realpath(folder);
	const expected: string = join(await realpath(dirname(folder)), basename(folder));
	return relative(expected, real) === '' ? real : null;
}

export async function isPlainTarget(path: string): Promise<boolean> {
	return stat(path).then(
		(stats: Stats): boolean => stats.isFile() && stats.nlink <= 1,
		(error: NodeJS.ErrnoException): boolean => {
			if (error.code === 'ENOENT') {
				return true;
			}
			throw error;
		},
	);
}

export async function resolveContained(root: string, path: string): Promise<string | null> {
	const exists: boolean = await lstat(path).then(
		(): boolean => true,
		(error: NodeJS.ErrnoException): boolean => {
			if (error.code === 'ENOENT') {
				return false;
			}
			throw error;
		},
	);
	if (!exists) {
		return path;
	}
	const real: string | null = await realpath(path).catch((): null => null);
	return real !== null && isInside(root, real) ? real : null;
}
