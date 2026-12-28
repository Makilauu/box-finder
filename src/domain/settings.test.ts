import { afterEach, describe, expect, test, vi } from 'vitest';
import { loadSettings } from './settings.ts';

afterEach(() => vi.unstubAllGlobals());

test.each([[['en-US', 'fr'], 'in'], [['en-GB', 'en-US'], 'cm'], [['fr-CH'], 'cm'], [['en'], 'cm']])('the first visit with %j starts in %s', (languages, unit) => {
  vi.stubGlobal('navigator', { languages });
  expect(loadSettings().unit).toBe(unit);
});

test('a unit once chosen stays, wherever one is', () => {
  vi.stubGlobal('navigator', { languages: ['en-US'] });
  localStorage.setItem('killian_preferred_unit', 'mm');
  expect(loadSettings().unit).toBe('mm');
});

describe('version 1 wrote a unit down only when it was changed', () => {
  // As it saved them: an order of its own from the first visit, in inches, and two examples in centimetres.
  const product = (length: string, unit: string) => ({ id: 'p', quantity: '9', dimensions: { length, width: length, height: length }, unit, rotationOptions: [] });
  const box = (id: string, unit: string, isExample = false) => ({ id, name: id, dimensions: { length: 20, width: 16, height: 12 }, unit, visible: true, ...(isExample ? { isExample } : {}) });
  const examples = [box('Petit carton', 'cm', true), box('Grand carton', 'cm', true)];
  const leave = (products: unknown, boxes: unknown) => {
    localStorage.setItem('killian_product_draft', JSON.stringify(products));
    localStorage.setItem('killian_box_database', JSON.stringify(boxes));
  };

  test.each([
    ['an order in inches', [product('6.125', 'in')], examples, 'in'],
    ['no order, but boxes in inches', [product('', 'in')], [box('a', 'in'), box('b', 'in'), box('c', 'cm')], 'in'],
    ['no order, and boxes in centimetres', [product('', 'in')], [box('a', 'cm')], 'cm'],
    ['nothing of their own', [product('', 'in')], examples, 'cm'],
    ['nothing that can be read', 'broken', { a: 1 }, 'cm'],
  ])('%s', (_, products, boxes, unit) => {
    vi.stubGlobal('navigator', { languages: ['fr-CH'] });
    leave(products, boxes);
    expect(loadSettings().unit).toBe(unit);
  });

  test.each([
    ['of someone who had some', [box('a', 'in')], [box('a', 'in'), box('b', 'cm'), box('c', 'cm')], 'in'],
    ['of someone who had only opened it', examples, [box('b', 'in'), box('c', 'in')], 'cm'],
  ])('it is found once: what happens later to the boxes %s changes nothing', (_, before, after, unit) => {
    vi.stubGlobal('navigator', { languages: ['fr-CH'] });
    leave([product('', 'in')], before);
    loadSettings();
    leave([product('', 'in')], after);
    expect(loadSettings().unit).toBe(unit);
  });

  test('a list brought in in inches says nothing of someone who never had version 1', () => {
    vi.stubGlobal('navigator', { languages: ['fr-CH'] });
    localStorage.setItem('killian_box_database', JSON.stringify([box('a', 'in')]));
    expect(loadSettings().unit).toBe('cm');
  });
});
