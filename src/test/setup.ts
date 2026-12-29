import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// Browsers now answer a scroll with a promise, Chrome first. An effect that hands it to React stops the page when one leaves it.
const scrolled = () => Promise.resolve();
Object.assign(window, { scroll: scrolled, scrollBy: scrolled, scrollTo: scrolled });
Object.assign(Element.prototype, { scroll: scrolled, scrollBy: scrolled, scrollTo: scrolled, scrollIntoView: scrolled });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);
