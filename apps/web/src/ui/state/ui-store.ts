import { create } from 'zustand';

export type Theme = 'dark' | 'light';

interface UiState {
  theme: Theme;
  toggleTheme: () => void;
}

/** A preferência passa a ser salva quando houver o adaptador de armazenamento (IndexedDB). */
export const useUiStore = create<UiState>()((set) => ({
  theme: 'dark',
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
}));
