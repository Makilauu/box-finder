import { describe, expect, test } from 'vitest';
import { NUMBERED_FROM, patternOf, PATTERNS } from './patterns.ts';
import { skinOf } from './skins.ts';

describe('the print patterns', () => {
  test('the clearest first, then they start again', () => {
    expect(PATTERNS.map(({ name }) => name)).toEqual(['solid', 'stripes', 'white', 'dots', 'kraft', 'grid']);
    expect([6, 7, 12].map((product) => patternOf(product).name)).toEqual(['solid', 'stripes', 'solid']);
  });

  test('products have numbers before two of them look the same', () => {
    expect(NUMBERED_FROM).toBeLessThanOrEqual(PATTERNS.length);
  });

  test('no two of them look the same: in ink and in black and white', () => {
    for (const look of [(product: number) => skinOf(product), (product: number) => skinOf(product, true)]) {
      const all = PATTERNS.map((_, product) => look(product).faces.join(' '));
      expect(new Set(all).size).toBe(PATTERNS.length);
    }
  });
});
