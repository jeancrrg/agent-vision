import { create, type StoreApi, type UseBoundStore } from 'zustand';

export type Theme = 'dark' | 'light';

export interface UiState {
	theme: Theme;
	toggleTheme: () => void;
}

export const useUiStore: UseBoundStore<StoreApi<UiState>> = create<UiState>()(
	(set: StoreApi<UiState>['setState']) => ({
		theme: 'light',
		toggleTheme: () =>
			set((state: UiState) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
	}),
);
