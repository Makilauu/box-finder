import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import links from '../../links/version1.fixture.json';
import { readVersion1Link, type Version1Offer } from '../../links/version1.ts';
import { Version1Page } from './Version1Page.tsx';

test('an offer of version 1 shows its prices as they were typed, and no total', () => {
  render(<Version1Page offer={readVersion1Link(links.compressed) as Version1Offer} />);
  const [one, two] = screen.getAllByRole('article').map((card) => card.textContent);
  expect(one).toContain('3,90 CHF la pièce');
  expect(one).toContain('1 box, 75% full');
  expect(two).toMatch(/2 boxes, .*2\.10$/); // two boxes, and not 4.20
});

test('a link of version 1 too long for its drawings says why the box looks empty', () => {
  const offer = readVersion1Link(links.compressed) as Version1Offer;
  const { rerender } = render(<Version1Page offer={offer} />);
  expect(screen.queryByText('Too many items to draw them one by one.')).toBeNull();
  rerender(<Version1Page offer={{ ...offer, choices: offer.choices.map((choice) => ({ ...choice, contents: [] })) }} />);
  expect(screen.getAllByText('Too many items to draw them one by one.')).toHaveLength(2);
});
