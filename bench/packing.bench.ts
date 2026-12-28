// How many boxes does it take? 400 orders, version 1 against this one.
//   npm run bench
//
// Version 1 is counted once its calculation errors were corrected: the numbers
// in orders.json only show what a better way of packing changes.
import { expect, test } from 'vitest';
import { type OrderLine, planBox, toUnits } from '../src/packing/index.ts';
import { faults } from '../src/test/planFaults.ts';
import orders from './orders.json';

/** Box in cm, gap at the walls, products (length, width, height, quantity, 1 = keep upright), boxes needed by version 1. */
type Order = [box: number[], margin: number, products: number[][], before: number];

const SETS: Record<string, string> = {
  everyday: 'Everyday orders: books, shoes, bottles, spare parts',
  random: 'Random orders',
  full: 'Random orders that fill a box to between 55 and 90%',
};

const cm = (value: number) => toUnits(value, 'cm');
const sizeOf = ([length, width, height]: number[]) => ({ length: cm(length), width: cm(width), height: cm(height) });

test('fewer boxes than version 1, and every plan can be packed', () => {
  const table = Object.entries(orders as unknown as Record<string, Order[]>).map(([set, list]) => {
    let before = 0;
    let after = 0;
    let same = 0;
    for (const [box, margin, products, old] of list) {
      const order = products.map((product): OrderLine =>
        ({ ...sizeOf(product), quantity: product[3], vertical: product[4] === 1 ? ['height'] : ['height', 'width', 'length'] }));
      const plan = planBox(order, sizeOf(box), cm(margin));
      if (!plan) throw new Error(`No plan for ${JSON.stringify(products)}`);
      expect(faults(order, sizeOf(box), cm(margin), plan)).toEqual([]);
      expect(plan.boxes).toBeLessThanOrEqual(old);
      before += old;
      after += plan.boxes;
      if (plan.boxes === old) same++;
    }
    return { orders: SETS[set], 'how many': list.length, 'version 1': before, now: after, change: `${Math.round((after / before - 1) * 100)}%`, 'orders without change': same };
  });
  console.table(table);
});
