/** Tiny persistent store over localStorage (every access wrapped in try/catch) with a Preact hook. */
import { useEffect, useState } from 'preact/hooks';

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: keep going in memory */
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export interface Store<T> {
  get(): T;
  set(patch: Partial<T> | ((prev: T) => T)): void;
  reset(): void;
  subscribe(fn: (v: T) => void): () => void;
}

export function createStore<T extends object>(key: string, defaults: T): Store<T> {
  let value: T = { ...defaults, ...readJSON<Partial<T>>(key, {}) };
  const subs = new Set<(v: T) => void>();
  const emit = () => subs.forEach((fn) => fn(value));
  return {
    get: () => value,
    set(patch) {
      value = typeof patch === 'function' ? patch(value) : { ...value, ...patch };
      writeJSON(key, value);
      emit();
    },
    reset() {
      value = { ...defaults };
      writeJSON(key, value);
      emit();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  const [v, setV] = useState(store.get());
  useEffect(() => {
    setV(store.get());
    return store.subscribe(setV);
  }, [store]);
  return v;
}
