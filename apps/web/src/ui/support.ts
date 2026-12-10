/** RF04, ADR-003: o app depende da File System Access API. */
export function hasDirectoryPicker(scope: object): boolean {
  return 'showDirectoryPicker' in scope && typeof scope.showDirectoryPicker === 'function';
}

/** `?demo=1` antes do hash, para valer em todas as rotas. */
export function isDemoMode(search: string): boolean {
  return new URLSearchParams(search).get('demo') === '1';
}
