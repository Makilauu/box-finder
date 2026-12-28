import { useSyncExternalStore } from 'react';

/** Follows a media query. Prefer CSS; this is for drawings, which are not the same on a phone. */
export const useMedia = (query: string): boolean =>
  useSyncExternalStore(
    (listener) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', listener);
      return () => list?.removeEventListener('change', listener);
    },
    () => window.matchMedia?.(query).matches ?? true,
  );

/** The width from which there is room for tables and drawings side by side. Same value in the style sheets. */
export const useWide = (): boolean => useMedia('(min-width: 721px)');
