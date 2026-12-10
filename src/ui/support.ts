export function hasDirectoryPicker(scope: object): boolean {
	return 'showDirectoryPicker' in scope && typeof scope.showDirectoryPicker === 'function';
}

export function isDemoMode(search: string): boolean {
	return new URLSearchParams(search).get('demo') === '1';
}
