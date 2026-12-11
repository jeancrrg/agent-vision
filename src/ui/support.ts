export function hasDirectoryPicker(scope: object): boolean {
	return 'showDirectoryPicker' in scope && typeof scope.showDirectoryPicker === 'function';
}

export function isDemoMode(search: string): boolean {
	return new URLSearchParams(search).get('demo') === '1';
}

export function resumeHash(hash: string, lastId: string | null): string | null {
	if (lastId === null || !['', '#', '#/'].includes(hash)) return null;
	return `#/p/${encodeURIComponent(lastId)}/monitoramento`;
}
