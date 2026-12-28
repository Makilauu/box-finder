import { describe, expect, test } from 'vitest';
import { planBox, toUnits, type LengthUnit } from '../packing/index.ts';
import { exampleBoxes } from './boxes.ts';
import { tightRoom } from './fit.ts';
import { checkDraft, exampleDraft, orderLines } from './order.ts';
import { searchBoxes, searchKey } from './search.ts';
import type { Box, Order, OrderProduct } from './types.ts';

const box = (length: number, width: number, height: number, changes: Partial<Box> = {}): Box =>
  ({ id: `${length}-${width}-${height}`, name: '', dimensions: { length, width, height }, unit: 'cm', visible: true, ...changes });
const product = (length: number, width: number, height: number, quantity: number, upright = false, unit: LengthUnit = 'cm'): OrderProduct =>
  ({ name: '', length: toUnits(length, unit), width: toUnits(width, unit), height: toUnits(height, unit), quantity, upright });
const order = (...products: OrderProduct[]): Order => ({ products, shipments: 1 });
const found = async (wanted: Order, boxes: Box[], margin = 0) => (await searchBoxes(wanted, boxes, margin)).results.map((result) => [result.box.id, result.boxes]);

describe('what version 1 got wrong', () => {
  test('eight 15 cm cubes go in one 30 cm box, not in eight', async () => {
    expect(await found(order(product(15, 15, 15, 8)), [box(30, 30, 30)])).toEqual([['30-30-30', 1]]);
  });
  test('the smallest box that works comes first, not one that is 12% full', async () => {
    const wanted = order(product(16, 22, 16, 3), product(31, 21, 7, 2));
    expect((await found(wanted, [box(60, 60, 60), box(80, 60, 60), box(50, 30, 30)]))[0]).toEqual(['50-30-30', 1]);
  });
  test('two boxes are enough where it showed four', async () => {
    const wanted = order(product(39, 28, 20, 14, true), product(31, 13, 4, 7, true), product(25, 24, 5, 10, true));
    expect((await found(wanted, [box(60, 60, 60), box(80, 60, 60)]))[0]).toEqual(['80-60-60', 2]);
  });
  test('a box filled to the last millimetre is not lost', async () => {
    const [result] = (await searchBoxes(order(product(10, 6, 4, 12)), [box(30, 12, 8), box(60, 40, 40)], 0)).results;
    expect(result).toMatchObject({ boxes: 1, fill: 1, box: { id: '30-12-8' } });
  });
  test('eight helmets take two boxes instead of four', async () => {
    expect(await found(order(product(29, 23, 17, 8)), [box(40, 40, 30)])).toEqual([['40-40-30', 2]]);
  });
  test('a quarter turn on the floor needs no permission', async () => {
    expect(await found(order(product(30, 40, 10, 1, true)), [box(40, 30, 10)])).toEqual([['40-30-10', 1]]);
  });
});

test('the example of the first visit: one 60×40×40, 94% full', async () => {
  const { results } = await searchBoxes(checkDraft(exampleDraft('cm')).order as Order, exampleBoxes('cm'), 0);
  expect(results.map(({ box: { name }, boxes, fill }) => [name, boxes, Math.round(fill * 100)])).toEqual([
    ['C-6440', 1, 94], ['C-6540', 1, 75], ['C-8640', 1, 47], ['C-4430', 2, 94], ['C-4330', 3, 83],
  ]);
  // The same in inches, where the examples have the same proportions.
  const inches = await searchBoxes(checkDraft(exampleDraft('in')).order as Order, exampleBoxes('in'), 0);
  expect(inches.results.map(({ boxes }) => boxes)).toEqual([1, 1, 1, 2, 3]);
});

describe('why nothing fits', () => {
  const boxes = [box(40, 30, 30), box(80, 60, 40)];
  const why = async (wanted: Order, margin = 0) => (await searchBoxes(wanted, boxes, margin)).blockers;
  const cm = (value: number) => toUnits(value, 'cm');
  test('too long: the side, and the longest room there is', async () => {
    expect(await why(order(product(10, 10, 10, 1), product(12, 12, 120, 1)))).toEqual([{ product: 1, reason: 'size', side: cm(120), room: cm(80), closest: { length: cm(80), width: cm(60), height: cm(40) } }]);
  });
  test('must stay upright, but would go in lying down', async () => {
    expect(await why(order(product(10, 10, 60, 1, true)))).toMatchObject([{ product: 0, reason: 'upright', side: cm(60), room: cm(40), closest: { height: cm(40) } }]);
  });
  test('too wide: the second side is to blame, not the longest', async () => {
    expect(await why(order(product(70, 70, 20, 1)))).toMatchObject([{ reason: 'size', side: cm(70), room: cm(60) }]);
  });
  test('two boxes miss by as much: the one with a single side to blame is closer', async () => {
    const two = [box(60, 50, 40), box(80, 60, 40)];
    const [blocker] = (await searchBoxes(order(product(65, 45, 45, 1)), two, 0)).blockers;
    expect(blocker).toMatchObject({ reason: 'size', side: cm(45), room: cm(40), closest: { length: cm(80) } });
  });
  test('would go in without the gap at the walls', async () => {
    expect(await why(order(product(80, 60, 40, 1)), cm(1))).toMatchObject([{ product: 0, reason: 'gap' }]);
  });
  test('each has a box, but no box takes them all', async () => {
    const tall = [box(20, 20, 90), box(60, 60, 10)];
    const answer = await searchBoxes(order(product(15, 15, 85, 1), product(55, 55, 8, 1)), tall, 0);
    expect(answer.blockers.map(({ reason }) => reason)).toEqual(['together', 'together']);
  });
});

test('the key of a search changes with whatever changes the answer, and nothing else', () => {
  const wanted = order(product(10, 10, 10, 1));
  const key = searchKey(wanted, [box(40, 30, 30)], 0);
  expect(searchKey({ ...wanted, products: [{ ...wanted.products[0], name: 'New name' }] }, [box(40, 30, 30, { price: 5, name: 'x' })], 0)).toBe(key);
  expect(searchKey(order(product(10, 10, 10, 2)), [box(40, 30, 30)], 0)).not.toBe(key);
  expect(searchKey(wanted, [box(40, 30, 31)], 0)).not.toBe(key);
  expect(searchKey(wanted, [box(40, 30, 30)], 1)).not.toBe(key);
});

test('a tight fit is told, room asked for at the walls included', () => {
  const size = { length: toUnits(30, 'cm'), width: toUnits(20, 'cm'), height: toUnits(10, 'cm') };
  const plan = (item: OrderProduct, margin = 0) => planBox(orderLines(order(item)), size, margin);
  const room = (item: OrderProduct, margin = 0) => {
    const answer = plan(item, margin);
    return answer && tightRoom(answer, size, margin);
  };
  expect(room(product(30, 20, 10, 1))).toBe(0);
  expect(room(product(29.8, 19, 9, 1))).toBe(toUnits(2, 'mm'));
  expect(room(product(29, 19, 9, 1))).toBeNull();
  expect(room(product(29, 19, 9, 1), toUnits(0.5, 'cm'))).toBe(0);
});
