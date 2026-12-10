/** Armazenamento do navegador: handles, preferências e cache (arquitetura §1.2). */
export interface Storage {
  /** Undefined se a chave não existe. */
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}
