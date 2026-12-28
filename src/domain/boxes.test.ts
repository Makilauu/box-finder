import { describe, expect, test } from 'vitest';
import { addBoxes, boxesInUse, BOXES_KEY, exampleBoxes, loadBoxes, saveBoxes, sizeOf } from './boxes.ts';
import type { Box } from './types.ts';

const own = (changes: Partial<Box> = {}): Box => ({ id: 'mine', name: 'Mine', dimensions: { length: 30, width: 20, height: 10 }, unit: 'cm', visible: true, ...changes });
const saved = (value: unknown) => localStorage.setItem(BOXES_KEY, typeof value === 'string' ? value : JSON.stringify(value));

describe('the list saved in the browser', () => {
  test('a first visit starts with the examples, in round sizes for everyone', () => {
    expect(loadBoxes('cm').map(({ name, dimensions }) => [name, dimensions.length])).toEqual([['C-4330', 40], ['C-4430', 40], ['C-6440', 60], ['C-6540', 60], ['C-8640', 80]]);
    expect(loadBoxes('in')[0]).toMatchObject({ unit: 'in', dimensions: { length: 16, width: 12, height: 12 } });
  });
  test('boxes of version 1 still load: no unit meant inches, no switch meant on', () => {
    saved([{ id: '1', name: 'Medium', dimensions: { length: 12, width: 10, height: 8 } }, { id: '2', name: 'Été', dimensions: { length: 40, width: 30, height: 25 }, unit: 'cm', visible: false }]);
    expect(loadBoxes('cm')).toMatchObject([{ name: 'Medium', unit: 'in', visible: true }, { name: 'Été', unit: 'cm', visible: false }]);
  });
  test('the two examples of version 1 give way to those of today', () => {
    saved([{ id: 'x', name: 'Petit carton', dimensions: { length: 20, width: 15, height: 10 }, unit: 'cm', isExample: true }]);
    expect(loadBoxes('cm')).toHaveLength(5);
  });
  test('an example that was changed keeps the change', () => {
    saveBoxes(exampleBoxes('cm').map((box, i) => (i === 0 ? { ...box, price: 9, visible: false } : box)));
    expect(loadBoxes('cm')[0]).toMatchObject({ price: 9, visible: false, isExample: true });
  });
  test('boxes that make no sense are left out, the others stay', () => {
    saved([null, 5, { id: 'a' }, { dimensions: { length: 0, width: 1, height: 1 } }, own(), { ...own(), id: 'b', price: 'free' }]);
    expect(loadBoxes('cm').map(({ id }) => id)).toEqual(['mine', 'b']);
  });
  test('a slip of the unit, 12 000 mm typed as centimetres, does not make a box vanish', () => {
    saved([own(), own({ id: 'long', dimensions: { length: 12_000, width: 2400, height: 2600 } }), own({ id: 'huge', dimensions: { length: 1e300, width: 1, height: 1 } })]);
    expect(loadBoxes('cm').map(({ id }) => id)).toEqual(['mine', 'long']);
  });
  test('a list emptied on purpose stays empty: the examples do not come back by themselves', () => {
    saved([]);
    expect(loadBoxes('cm')).toEqual([]);
  });
  test('two boxes never share an id: one can be deleted without the other', () => {
    saved([own(), own({ name: 'Copy' })]);
    expect(new Set(loadBoxes('cm').map(({ id }) => id)).size).toBe(2);
  });
  test('a list that cannot be read is put aside, not wiped out', () => {
    saved('{"broken');
    expect(loadBoxes('cm')).toHaveLength(5);
    expect(localStorage.getItem('killian_box_database_unreadable')).toBe('{"broken');
  });
});

test('the first box of the user\'s own sends the examples away', () => {
  expect(addBoxes(exampleBoxes('cm'), [own()]).map(({ id }) => id)).toEqual(['mine']);
  expect(addBoxes([own(), own({ id: 'b' })], [own({ id: 'b', name: 'New' }), own({ id: 'c' })]).map(({ name }) => name)).toEqual(['Mine', 'New', 'Mine']);
});

test('only the boxes in use are proposed', () => {
  expect(boxesInUse([own(), own({ id: 'b', visible: false })]).map(({ id }) => id)).toEqual(['mine']);
  // 12 000 mm typed as centimetres.
  expect(boxesInUse([own(), own({ id: 'long', dimensions: { length: 12_000, width: 2400, height: 2600 } })]).map(({ id }) => id)).toEqual(['mine']);
});

test('the same box has the same size in every unit', () => {
  const sizes = [own({ dimensions: { length: 25.4, width: 50.8, height: 2.54 } }), own({ unit: 'mm', dimensions: { length: 254, width: 508, height: 25.4 } }), own({ unit: 'in', dimensions: { length: 10, width: 20, height: 1 } })].map(sizeOf);
  expect(sizes[1]).toEqual(sizes[0]);
  expect(sizes[2]).toEqual(sizes[0]);
});
