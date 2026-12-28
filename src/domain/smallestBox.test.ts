import { expect, test } from 'vitest';
import { canEnter, toUnits } from '../packing/index.ts';
import { orderLines } from './order.ts';
import { smallestBox } from './search.ts';
import type { OrderProduct } from './types.ts';

const cm = (value: number) => toUnits(value, 'cm');
const product = (length: number, width: number, height: number, upright = false): OrderProduct =>
  ({ name: '', length: cm(length), width: cm(width), height: cm(height), quantity: 1, upright });

test('the box to add takes each product of the order, the way it must stand', () => {
  const orders = [
    [product(10, 10, 10), product(12, 12, 120)],
    [product(10, 10, 60, true), product(80, 5, 5)],
    [product(5, 90, 5), product(40, 40, 3, true), product(1, 1, 1)],
  ];
  for (const products of orders) {
    for (const margin of [0, cm(1)]) {
      const box = smallestBox({ products }, margin);
      expect(orderLines({ products }).every((line) => canEnter(line, box, margin))).toBe(true);
    }
  }
  expect(smallestBox({ products: orders[0] }, 0)).toEqual({ length: cm(120), width: cm(12), height: cm(12) });
  expect(smallestBox({ products: orders[1] }, cm(1))).toEqual({ length: cm(82), width: cm(12), height: cm(62) });
});
