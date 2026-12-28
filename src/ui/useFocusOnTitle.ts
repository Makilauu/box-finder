import { type RefObject, useEffect } from 'react';

/** On a new screen what was clicked is gone, and the focus with it: a keyboard or a screen reader goes on from the title. */
export const useFocusOnTitle = (screen: RefObject<HTMLElement | null>): void =>
  useEffect(() => {
    // Not in a tab that has just been opened: the focus would skip the header.
    if (window.history.length > 1) screen.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [screen]);
