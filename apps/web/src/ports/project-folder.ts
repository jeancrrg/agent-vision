/**
 * Pasta do projeto (ADR-006). Caminhos relativos à raiz, com "/", sem "." ou "..".
 * Quem restringe os caminhos graváveis (RNF04) é o serviço de escrita da aplicação.
 */
export interface ProjectFolder {
  readonly name: string;
  /** Filhos diretos; "" é a raiz. Diretório inexistente devolve lista vazia. */
  list(path: string): Promise<DirectoryEntry[]>;
  /** Null se o arquivo não existe. */
  stat(path: string): Promise<FileStat | null>;
  readText(path: string): Promise<string | null>;
  /** Bytes a partir de `offset`, para a leitura incremental (RNF09). */
  readBytes(path: string, offset: number): Promise<Uint8Array | null>;
  /** Cria ou substitui o arquivo, com os diretórios que faltarem. */
  writeText(path: string, content: string): Promise<void>;
  /** Remove arquivo ou diretório com o conteúdo; inexistente não é erro. */
  remove(path: string): Promise<void>;
}

export interface DirectoryEntry {
  name: string;
  kind: 'file' | 'directory';
}

export interface FileStat {
  /** Em bytes. */
  size: number;
  /** Milissegundos desde a época Unix. */
  lastModified: number;
}
