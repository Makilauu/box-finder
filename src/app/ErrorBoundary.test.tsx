import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary.tsx';

const Broken = (): never => {
  throw new Error('broken');
};

test('a page opened from a link never goes blank, and does not speak of boxes the reader does not have', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<ErrorBoundary received><Broken /></ErrorBoundary>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This page stopped working');
  expect(screen.getByText(/answer the person who sent you this link/)).toBeTruthy();
  expect(screen.queryByText(/Your boxes/)).toBeNull();
});
