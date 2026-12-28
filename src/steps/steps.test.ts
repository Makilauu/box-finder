import { describe, expect, test } from 'vitest';
import { checkDraft, exampleDraft, orderLines } from '../domain/order.ts';
import type { Order, Size } from '../domain/types.ts';
import { planBox, toUnits, type PackedBox, type PlacedItem } from '../packing/index.ts';
import { describeStep, postureOf, type StepFacts } from './stepFacts.ts';
import { instruction } from './stepTexts.ts';

const cm = (value: number) => toUnits(value, 'cm');
const size = (length: number, width: number, height: number): Size => ({ length: cm(length), width: cm(width), height: cm(height) });
const at = (x: number, y: number, z: number, length: number, width: number, height: number, product = 0): PlacedItem => ({ product, x: cm(x), y: cm(y), z: cm(z), ...size(length, width, height) });
const box = size(60, 40, 40);
/** One step made of these pieces, on top of others. */
const step = (items: PlacedItem[], below: PlacedItem[] = []): Pick<PackedBox, 'items' | 'steps'> => ({
  items: [...below, ...items],
  steps: [{ product: items[0].product, level: below.length > 0 ? 2 : 1, vertical: 'height', count: items.length, items: items.map((_, i) => below.length + i) }],
});
const say = (pieces: PlacedItem[], products: Size[], below: PlacedItem[] = [], language: 'en' | 'fr' = 'en') =>
  instruction(describeStep(box, products, step(pieces, below), 0) as StepFacts, ['Valve', 'Filter'], language);

test('how a product lies', () => {
  const brick = size(30, 20, 10);
  expect([10, 20, 30].map((height) => postureOf(brick, cm(height)))).toEqual(['flat', 'edge', 'upright']);
  expect(postureOf(size(20, 20, 10), cm(20))).toBe('edge');
  expect(postureOf(size(40, 10, 10), cm(40))).toBe('upright');
  expect(postureOf(size(10, 10, 10), cm(10))).toBeNull();
  // What the seller asked to keep upright is never said to be flat, nor any way up.
  expect([size(10, 10, 10), size(22, 19, 14)].map((product) => postureOf({ ...product, upright: true }, product.height))).toEqual(['upright', 'upright']);
});

describe('where and how, in words', () => {
  const brick = size(20, 10, 10);
  test('one piece, a row, a file, a grid', () => {
    expect(say([at(0, 0, 0, 20, 10, 10)], [brick])).toBe('Flat, layer 1, at the back, on the left.');
    expect(say([at(0, 0, 0, 20, 10, 10), at(20, 0, 0, 20, 10, 10), at(40, 0, 0, 20, 10, 10)], [brick])).toBe('Flat, layer 1, at the back. Side by side.');
    expect(say([0, 10, 20, 30].map((y) => at(40, y, 0, 20, 10, 10)), [brick])).toBe('Flat, layer 1, on the right. One behind the other, from the back.');
    const grid = [0, 10, 20, 30].flatMap((y) => [0, 20, 40].map((x) => at(x, y, 0, 20, 10, 10)));
    expect(say(grid, [brick])).toBe('Flat, layer 1, from wall to wall. Four rows of three.');
    expect(say(grid, [brick], [], 'fr')).toBe('À plat, niveau 1, d’un bord à l’autre. Quatre rangées de trois.');
  });
  test('pieces turned a quarter stay in the same step', () => {
    const pinwheel = [at(0, 0, 0, 20, 10, 10), at(20, 0, 0, 10, 20, 10), at(10, 20, 0, 20, 10, 10), at(0, 10, 0, 10, 20, 10)];
    expect(say(pinwheel, [brick])).toContain('2 lengthwise, 2 across.');
    expect(say(pinwheel, [brick], [], 'fr')).toContain('2 en long, 2 en travers.');
  });
  test('two separate groups, then too many to say', () => {
    expect(say([at(0, 0, 0, 20, 10, 10), at(40, 30, 0, 20, 10, 10)], [brick])).toBe('Flat, layer 1, 1 at the back, on the left, 1 at the front, on the right.');
    const corners = [[0, 0], [40, 0], [0, 30], [40, 30]].map(([x, y]) => at(x, y, 0, 20, 10, 10));
    expect(say(corners, [brick])).toBe('Flat, layer 1, where the drawing shows.');
  });
  test('next to another group of the step, a group does not go from wall to wall', () => {
    const cube = size(10, 10, 10);
    const files = [0, 10, 20, 30, 40].map((x) => at(x, 0, 0, 10, 10, 10));
    expect(say(files.slice(0, 5), [cube])).toContain('at the back.');
    expect(say([...files, at(52, 0, 0, 8, 10, 10)], [cube])).toMatch(/5 at the back, on the left, 1 at the back, on the right/);
  });
  test('what it rests on is named as typed', () => {
    const on = [at(0, 0, 10, 20, 10, 10, 1)];
    expect(say(on, [brick, brick], [at(0, 0, 0, 20, 10, 10)])).toBe('Flat, layer 2, at the back, on the left. On top of: Valve.');
    expect(say(on, [brick, brick], [at(0, 0, 0, 20, 10, 10)], 'fr')).toBe('À plat, niveau 2, au fond, à gauche. Par-dessus\u00a0: Valve.');
  });
});

test('every step of the example can be said, in both languages', () => {
  const order = checkDraft(exampleDraft('cm')).order as Order;
  const plan = planBox(orderLines(order), box, 0);
  const packed = plan?.contents[0] as PackedBox;
  const names = order.products.map((product) => product.name);
  const said = packed.steps.map((_, i) => describeStep(box, order.products, packed, i) as StepFacts).flatMap((facts) => [instruction(facts, names, 'en'), instruction(facts, names, 'fr')]);
  expect(said.length).toBe(packed.steps.length * 2);
  expect(said.filter((text) => /undefined|NaN|,,|\s,/.test(text))).toEqual([]);
});

test('places are measured inside the gap', () => {
  // 25 cm inside a gap of 2: the large piece takes 21 of them, and the small one needs the 4 that are left.
  const depthOfLarge = (large: number, small: number) => {
    const items = [at(2, large, 2, 20, 21, 10), at(2, small, 2, 20, 4, 10, 1)];
    const steps = [0, 1].map((product) => ({ product, level: 1, vertical: 'height' as const, count: 1, items: [product] }));
    return describeStep(size(60, 29, 20), [size(20, 21, 10), size(20, 4, 10)], { items, steps }, 0)?.groups[0].place.depth;
  };
  expect(depthOfLarge(2, 23)).toBe('back');
  expect(depthOfLarge(6, 2)).toBe('front');
});

test('against a wall is not in the middle', () => {
  const order = checkDraft(exampleDraft('cm')).order as Order;
  const names = order.products.map((product) => product.name);
  const large = size(60, 50, 40);
  const [packed] = planBox(orderLines(order), large, 0)?.contents ?? [];
  // 40 of the 50 cm, from the back: the next step needs the 10 cm left at the front.
  expect(instruction(describeStep(large, order.products, packed, 0) as StepFacts, names, 'en')).toContain('at the back');
  const gap = 2;
  const wide = size(60 + 2 * gap, 50 + 2 * gap, 40 + 2 * gap);
  const [apart] = planBox(orderLines(order), wide, cm(gap))?.contents ?? [];
  expect(describeStep(wide, order.products, apart, 0)).toEqual(describeStep(large, order.products, packed, 0));
});

test('pieces too many to be placed one by one give no description', () => {
  expect(describeStep(box, [size(1, 1, 1)], { items: [], steps: [{ product: 0, level: 1, vertical: 'height', count: 9000, items: [] }] }, 0)).toBeNull();
});
