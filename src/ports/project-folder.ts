export interface ProjectFolder {
	readonly name: string;
	list(path: string): Promise<DirectoryEntry[]>;
	exists(path: string): Promise<boolean>;
	stat(path: string): Promise<FileStat | null>;
	readText(path: string): Promise<string | null>;
	readBytes(path: string, offset: number): Promise<Uint8Array | null>;
	writeText(path: string, content: string): Promise<void>;
	createDirectory(path: string): Promise<void>;
	remove(path: string): Promise<void>;
}

export interface DirectoryEntry {
	name: string;
	kind: 'file' | 'directory';
}

export interface FileStat {
	size: number;
	lastModified: number;
}
