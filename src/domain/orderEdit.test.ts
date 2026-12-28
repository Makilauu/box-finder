import { describe, expect, test } from 'vitest';
import type { LengthUnit } from '../packing/units.ts';
import { toUnits } from '../packing/units.ts';
import { checkDraft, convertDraft, emptyDraft, emptyLine } from './order.ts';
import { changeLine, isConverted, keepNumbers, putLineBack, removeLine } from './orderEdit.ts';
import type { DraftLine, OrderDraft } from './types.ts';

const product = (name: string, length: string, width: string, height: string): DraftLine =>
  ({ ...emptyLine(), name, length, width, height, quantity: '1' });
const orderOf = (unit: LengthUnit, ...lines: DraftLine[]): OrderDraft => ({ unit, shipments: '1', lines });

const sizes = ({ lines }: OrderDraft, line = 0) => [lines[line].length, lines[line].width, lines[line].height];
const names = ({ lines }: OrderDraft) => lines.map((line) => line.name);
/** The same order after changing the unit several times in a row. */
const through = (draft: OrderDraft, ...units: LengthUnit[]) => units.reduce((current, unit) => convertDraft(current, unit, 'en'), draft);

test('changing a line leaves the others alone', () => {
  const draft = orderOf('cm', product('A', '1', '2', '3'), product('B', '1', '2', '3'));
  const changed = changeLine(draft, draft.lines[0].id, { name: 'A2', upright: true });
  expect(changed.lines[0]).toEqual({ ...draft.lines[0], name: 'A2', upright: true });
  expect(changed.lines[1]).toBe(draft.lines[1]);
});

describe('keeping the numbers as typed after a change of unit', () => {
  const typed = orderOf('cm', product('A', '30', '20,5', '10'));

  test.each<[LengthUnit[]]>([[['in']], [['mm', 'in']]])('through %j, only the unit changes', (units) => {
    const kept = keepNumbers(through(typed, ...units));
    expect(kept.unit).toBe('in');
    expect(sizes(kept)).toEqual(['30', '20,5', '10']);
    expect(checkDraft(kept).order?.products[0].length).toBe(toUnits(30, 'in'));
  });

  test('a number typed since then stays too', () => {
    const converted = through(typed, 'in');
    expect(sizes(keepNumbers(changeLine(converted, converted.lines[0].id, { width: '7' })))).toEqual(['30', '7', '10']);
  });

  test('is only proposed when something was converted', () => {
    expect(isConverted(typed)).toBe(false);
    expect(isConverted(through(typed, 'in'))).toBe(true);
    expect(isConverted(through(typed, 'in', 'cm'))).toBe(false);
    expect(isConverted(keepNumbers(through(typed, 'in')))).toBe(false);
    expect(isConverted(through(emptyDraft('cm'), 'in'))).toBe(false);
  });
});

describe('removing a product, and taking it back', () => {
  const [a, b, c] = ['A', 'B', 'C'].map((name) => product(name, '1', '2', '3'));
  const before = orderOf('cm', a, b, c);

  test('it goes back to its place', () => {
    const after = removeLine(before, b.id);
    expect(names(after)).toEqual(['A', 'C']);
    expect(names(putLineBack(after, b.id, before, 'en'))).toEqual(['A', 'B', 'C']);
  });

  test('several removed in a row all go back to their place, in any order', () => {
    const withoutA = removeLine(before, a.id);
    const withoutAB = removeLine(withoutA, b.id);
    expect(names(putLineBack(putLineBack(withoutAB, a.id, before, 'en'), b.id, withoutA, 'en'))).toEqual(['A', 'B', 'C']);
    expect(names(putLineBack(putLineBack(withoutAB, b.id, withoutA, 'en'), a.id, before, 'en'))).toEqual(['A', 'B', 'C']);
  });

  test('there is always a line to type in, and it leaves when the product comes back', () => {
    const only = orderOf('cm', a);
    const none = removeLine(only, a.id);
    expect(names(none)).toEqual(['']);
    expect(names(putLineBack(none, a.id, only, 'en'))).toEqual(['A']);
  });

  test('it comes back in the unit of now', () => {
    const after = through(removeLine(before, b.id), 'mm');
    expect(sizes(putLineBack(after, b.id, before, 'en'), 1)).toEqual(['10', '20', '30']);
  });
});
