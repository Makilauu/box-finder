import { expect, test } from 'vitest';
import type { Size } from '../domain/types.ts';
import { besideBox } from './besideBox.ts';

const size = (length: number, width: number, height: number): Size => ({ length, width, height });
const CASES: [Size, Size, 'length' | 'height'][] = [
  [size(80, 60, 40), size(120, 12, 12), 'length'],
  [size(80, 60, 40), size(82, 61, 41), 'length'],
  [size(20, 20, 20), size(500, 2, 2), 'length'],
  [size(80, 60, 40), size(10, 10, 60), 'height'],
  [size(80, 60, 40), size(200, 100, 41), 'height'],
];

test.each(CASES)('box %o, product %o, along the %s: both in the frame, without touching', (box, shown, along) => {
  const { project, piece, scale } = besideBox(box, shown, along, 580, 600);
  const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => [i, j, k])));
  const seen = [...corners.map(([i, j, k]) => project(piece.x + i * piece.length, piece.y + j * piece.width, k * piece.height)),
    ...corners.map(([i, j, k]) => project(i * box.length, j * box.width, k * box.height))];
  // 60 pixels are left on each side for the figures.
  expect(Math.min(...seen.map(([x]) => x))).toBeGreaterThan(60);
  expect(Math.max(...seen.map(([x]) => x))).toBeLessThan(580 - 60);
  expect(Math.min(...seen.map(([, y]) => y))).toBeGreaterThan(0);
  expect(Math.max(...seen.map(([, y]) => y))).toBeLessThan(600 - 40);
  // On the ground, between them, there is room for a figure.
  const gap = along === 'length' ? piece.y - box.width - piece.height : -(piece.x + piece.length - (piece.y - box.width));
  expect(gap * scale).toBeGreaterThan(50);
});
