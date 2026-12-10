import { create } from 'zustand';

export type Theme = 'dark' | 'light';

interface UiState {
  theme: Theme;
  toggleTheme: () => void;
}

/**
 * Tema padrão é o claro; o escuro fica no botão de alternância.
 * A preferência passa a ser salva quando houver o adaptador de armazenamento (IndexedDB).
 */
export const useUiStore = create<UiState>()((set) => ({
  theme: 'light',
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
}));
