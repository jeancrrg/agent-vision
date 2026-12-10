import { create } from 'zustand';

export type Theme = 'dark' | 'light';

interface UiState {
	theme: Theme;
	toggleTheme: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
	theme: 'light',
	toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
}));
