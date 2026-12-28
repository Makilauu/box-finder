import { useSyncExternalStore } from 'react';

/** A value that components can watch. Enough for this app: no library needed. */
export interface Store<T> {
  get: () => T;
  /** Merges the changes. Components watching something else do not redraw. */
  set: (changes: Partial<T> | ((current: T) => Partial<T>)) => void;
  subscribe: (listener: () => void) => () => void;
}

export const createStore = <T extends object>(initial: T): Store<T> => {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (changes) => {
      const next = typeof changes === 'function' ? changes(current) : changes;
      current = { ...current, ...next };
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

/** `select` must return a stable value (a field of the state), not a new object each time. */
export const useStore = <T extends object, S>(store: Store<T>, select: (state: T) => S): S =>
  useSyncExternalStore(store.subscribe, () => select(store.get()));
