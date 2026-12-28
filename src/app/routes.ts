// One address per screen, after the #: the Back button works, and the web
// server only ever serves one page.
import { useSyncExternalStore } from 'react';

export const SCREENS = ['order', 'box', 'packing', 'offer', 'offers', 'boxes', 'label'] as const;
export type Screen = (typeof SCREENS)[number];

export const screenOf = (hash: string): Screen => {
  const name = hash.replace(/^#/, '');
  return SCREENS.find((screen) => screen === name) ?? 'order';
};

export const href = (screen: Screen): string => `#${screen}`;

export const go = (screen: Screen): void => {
  window.location.hash = screen;
};

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

export const useHash = (): string => useSyncExternalStore(subscribe, () => window.location.hash);
export const useScreen = (): Screen => screenOf(useHash());
