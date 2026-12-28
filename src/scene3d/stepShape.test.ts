import { describe, expect, test } from 'vitest';
import type { Block } from '../drawing/badges.ts';
import { type Segment, shapeOf } from './stepShape.ts';

/** A piece on the floor, 10 high: `x` and `z` of its corner at the back on the left, then its sizes along them. */
const piece = (x: number, z: number, length = 10, width = 10): Block => ({ from: [x, 0, z], to: [x + length, 10, z + width] });
const lengthOf = ({ from, to }: Segment): number => Math.hypot(...from.map((v, i) => to[i] - v));
const total = (segments: readonly Segment[]): number => segments.reduce((sum, segment) => sum + lengthOf(segment), 0);

describe('the outline of a step', () => {
  test('one piece: its twelve edges and one arrow in the middle', () => {
    const { base, seams, edges, feet } = shapeOf([piece(5, 5, 20, 10)]);
    expect(base).toHaveLength(4);
    expect(seams).toEqual([]);
    expect(edges).toHaveLength(12);
    expect(total(edges)).toBe(4 * (20 + 10 + 10));
    expect(feet).toEqual([[15, 0, 10]]);
  });

  test('pieces that touch are one thing: long sides around them, a seam between them', () => {
    const { base, seams, edges, feet } = shapeOf([piece(0, 0), piece(10, 0), piece(20, 0)]);
    expect(base).toHaveLength(4);
    expect(total(base)).toBe(2 * (30 + 10));
    expect(seams).toHaveLength(2);
    expect(edges).toHaveLength(12);
    expect(feet).toEqual([[15, 0, 5]]);
  });

  test('a seam that runs across several pieces is one line', () => {
    const { seams } = shapeOf([piece(0, 0), piece(10, 0), piece(0, 10), piece(10, 10)]);
    expect(seams.map(lengthOf)).toEqual([20, 20]);
  });

  test('some turned a quarter turn: the outline follows the whole', () => {
    // Two lengthwise, one behind the other, and one across on their right, which sticks out at the front.
    const { base, seams, feet } = shapeOf([piece(0, 0, 20, 10), piece(0, 10, 20, 10), piece(20, 0, 10, 25)]);
    expect(base).toHaveLength(6);
    expect(total(base)).toBe(2 * (30 + 25));
    expect(total(seams)).toBe(20 + 20);
    expect(feet).toHaveLength(1);
  });

  test('around a hole, the outline has an inside too', () => {
    const ring = [piece(0, 0, 20, 10), piece(20, 0, 10, 20), piece(10, 20, 20, 10), piece(0, 10, 10, 20)];
    const { base, feet } = shapeOf(ring);
    expect(total(base)).toBe(4 * 30 + 4 * 10);
    expect(feet).toHaveLength(1);
  });

  test('separate groups have an arrow each, unless there are too many of them', () => {
    const apart = (count: number) => Array.from({ length: count }, (_, i) => piece(i * 20, 0));
    expect(shapeOf(apart(3)).feet).toHaveLength(3);
    expect(shapeOf(apart(3)).base).toHaveLength(12);
    expect(shapeOf(apart(9)).feet).toEqual([[85, 0, 5]]);
  });

  test('a corner that touches another does not make one group of two', () => {
    expect(shapeOf([piece(0, 0), piece(10, 10)]).feet).toHaveLength(2);
  });
});

test('thousands of pieces: each one is read a few times, and never compared with all the others', () => {
  const readsPerPiece = (rows: number, perRow: number): number => {
    let reads = 0;
    const pieces = Array.from({ length: rows * perRow }, (_, i): Block => {
      const { from, to } = piece((i % perRow) * 10, Math.floor(i / perRow) * 10);
      return {
        get from() { reads++; return from; },
        get to() { reads++; return to; },
      };
    });
    shapeOf(pieces);
    return reads / pieces.length;
  };
  expect(readsPerPiece(50, 100)).toBeLessThanOrEqual(readsPerPiece(2, 5) + 1);
  expect(readsPerPiece(2500, 2)).toBeLessThanOrEqual(readsPerPiece(2, 5) + 1);
});
