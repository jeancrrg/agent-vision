export function assertFolderPath(path: string): string {
	const invalid: boolean = path
		.split('/')
		.some(
			(part: string) => part === '' || part === '.' || part === '..' || part.includes('\\'),
		);
	if (invalid) throw new Error(`Caminho inválido: "${path}"`);
	return path;
}
