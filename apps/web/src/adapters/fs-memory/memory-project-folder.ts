import type { Clock } from '../../ports/clock';
import type { DirectoryEntry, ProjectFolder } from '../../ports/project-folder';

export interface MemoryProjectFolder extends ProjectFolder {
  /** Fora da porta: simula o coletor acrescentando eventos em testes e demonstração. */
  appendText(path: string, content: string): void;
}

interface MemoryFile {
  bytes: Uint8Array;
  lastModified: number;
}

function assertPath(path: string): string {
  const invalid = path
    .split('/')
    .some((part) => part === '' || part === '.' || part === '..' || part.includes('\\'));
  if (invalid) throw new Error(`Caminho inválido: "${path}"`);
  return path;
}

/** Executa já, mas entrega erro como promessa rejeitada, como a API de arquivos do navegador. */
const defer = <T>(operation: () => T): Promise<T> => new Promise((resolve) => resolve(operation()));

export function createMemoryProjectFolder(
  name: string,
  initial: Record<string, string> = {},
  clock: Clock = { now: () => new Date() },
): MemoryProjectFolder {
  const files = new Map<string, MemoryFile>();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const isDirectory = (path: string) => [...files.keys()].some((key) => key.startsWith(`${path}/`));
  const find = (path: string) => files.get(assertPath(path));

  function save(path: string, bytes: Uint8Array) {
    const parts = assertPath(path).split('/');
    const underFile = parts.slice(1).some((_, i) => files.has(parts.slice(0, i + 1).join('/')));
    if (underFile || isDirectory(path)) throw new Error(`Não é possível gravar em "${path}"`);
    files.set(path, { bytes, lastModified: clock.now().getTime() });
  }

  for (const [path, content] of Object.entries(initial)) save(path, encoder.encode(content));

  return {
    name,

    list: (path) =>
      defer(() => {
        const prefix = path === '' ? '' : `${assertPath(path)}/`;
        const entries = new Map<string, DirectoryEntry['kind']>();
        for (const key of files.keys()) {
          if (!key.startsWith(prefix)) continue;
          const [child, ...rest] = key.slice(prefix.length).split('/');
          entries.set(child!, rest.length > 0 ? 'directory' : 'file');
        }
        return [...entries]
          .map(([entry, kind]) => ({ name: entry, kind }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }),

    stat: (path) =>
      defer(() => {
        const file = find(path);
        return file ? { size: file.bytes.length, lastModified: file.lastModified } : null;
      }),

    readText: (path) =>
      defer(() => {
        const file = find(path);
        return file ? decoder.decode(file.bytes) : null;
      }),

    readBytes: (path, offset) =>
      defer(() => {
        if (offset < 0) throw new Error('Offset negativo');
        return find(path)?.bytes.slice(offset) ?? null;
      }),

    writeText: (path, content) => defer(() => save(path, encoder.encode(content))),

    remove: (path) =>
      defer(() => {
        assertPath(path);
        for (const key of files.keys()) {
          if (key === path || key.startsWith(`${path}/`)) files.delete(key);
        }
      }),

    appendText(path, content) {
      const previous = find(path)?.bytes ?? new Uint8Array();
      save(path, new Uint8Array([...previous, ...encoder.encode(content)]));
    },
  };
}
