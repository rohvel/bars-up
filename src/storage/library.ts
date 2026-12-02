/** Beat library preferences: favorites and last choices (built-in refs "b:<id>", imported "t:<id>"). */
import { createStore } from './store';

export interface LibraryState {
  favorites: string[];
  lastPlayed: Record<string, number>;
  customCategories: string[];
}

export const libraryStore = createStore<LibraryState>('barsup:library:v1', { favorites: [], lastPlayed: {}, customCategories: [] });

export function toggleFavorite(ref: string) {
  libraryStore.set((s) => ({
    ...s,
    favorites: s.favorites.includes(ref) ? s.favorites.filter((f) => f !== ref) : [...s.favorites, ref],
  }));
}

export function touchPlayed(ref: string) {
  libraryStore.set((s) => ({ ...s, lastPlayed: { ...s.lastPlayed, [ref]: Date.now() } }));
}
