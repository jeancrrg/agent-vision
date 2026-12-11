export class InvalidEncodingError extends Error {
	readonly path: string;

	constructor(path: string) {
		super(`Arquivo que não é UTF-8: "${path}"`);
		this.name = 'InvalidEncodingError';
		this.path = path;
	}
}

export function decodeUtf8(bytes: Uint8Array, path: string): string {
	try {
		return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
	} catch (error) {
		if (error instanceof TypeError) throw new InvalidEncodingError(path);
		throw error;
	}
}
