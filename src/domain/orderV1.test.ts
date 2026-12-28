import { describe, expect, test } from 'vitest';
import { toUnits } from '../packing/units.ts';
import { checkDraft, convertDraft, loadDraft } from './order.ts';
import { readVersion1Draft } from './orderV1.ts';

/** A product as version 1 saved it. */
const saved = (unit: string | undefined, length: unknown, width: unknown, height: unknown, quantity: unknown = 1) =>
  ({ id: 'old', quantity, dimensions: { length, width, height }, unit, rotationOptions: ['flipped'] });

describe('the order typed in version 1', () => {
  test('is found again, as typed', () => {
    const draft = readVersion1Draft([saved('cm', '30', '20.5', '10', 4), saved('cm', '15', '10', '0.75', '12')]);
    expect(draft).toMatchObject({
      unit: 'cm',
      shipments: '1',
      lines: [
        { name: '', length: '30', width: '20.5', height: '10', quantity: '4', upright: false },
        { name: '', length: '15', width: '10', height: '0.75', quantity: '12', upright: false },
      ],
    });
    expect(draft?.isExample).toBeUndefined();
  });

  test('without a unit, it was in inches', () => {
    expect(readVersion1Draft([saved(undefined, '12', '8', '8')])?.unit).toBe('in');
  });

  test('there is one unit now: the sizes typed in another one say so, and stay exact', () => {
    const draft = readVersion1Draft([saved('in', '6', '4', '4'), saved('cm', '15', '10', '')]);
    if (!draft) throw new Error('Nothing read.');
    expect(draft.unit).toBe('in');
    expect(draft.lines.map((l) => [l.length, l.width, l.height])).toEqual([['6', '4', '4'], ['15 cm', '10 cm', '']]);
    const complete = { ...draft, lines: draft.lines.map((l) => ({ ...l, height: '4' })) };
    expect(checkDraft(complete).order?.products.map((p) => p.length)).toEqual([toUnits(6, 'in'), toUnits(15, 'cm')]);
    expect(convertDraft(draft, 'cm', 'en').lines.map((l) => l.length)).toEqual(['15.24', '15']);
  });

  test('a line half filled in is kept, an empty one is not', () => {
    const draft = readVersion1Draft([saved('cm', '', '', ''), saved('cm', '30', '', '')]);
    expect(draft?.lines.map((l) => l.length)).toEqual(['30']);
  });

  test.each([null, 'text', {}, [], [null, 7], [{ quantity: 1 }], [saved('cm', '', '', '')]])('%j is no order', (raw) => {
    expect(readVersion1Draft(raw)).toBeNull();
  });

  test('it is only read when version 2 has nothing saved, and it is never erased', () => {
    localStorage.setItem('killian_product_draft', JSON.stringify([saved('cm', '30', '20', '10')]));
    expect(loadDraft('cm').lines[0].length).toBe('30');
    localStorage.setItem('killian_order', JSON.stringify({ unit: 'cm', shipments: '1', lines: [{ name: 'New', length: '1' }] }));
    expect(loadDraft('cm').lines[0].name).toBe('New');
    expect(localStorage.getItem('killian_product_draft')).toContain('"30"');
  });
});
