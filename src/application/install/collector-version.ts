const VERSION_LINE: RegExp = /^\uFEFF?\/\/ agent-vision collector (\d+\.\d+\.\d+)\r?(?:\n|$)/;

export function readCollectorVersion(content: string | null): string | null {
	return VERSION_LINE.exec(content ?? '')?.[1] ?? null;
}

export function compareVersions(left: string, right: string): number {
	const others: number[] = right.split('.').map(Number);
	for (const [index, part] of left.split('.').map(Number).entries()) {
		const difference: number = part - (others[index] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}
