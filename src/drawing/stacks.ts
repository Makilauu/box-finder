// One product on the ground: a few pieces of it, in small stacks.
import type { Size } from '../domain/types.ts';
import type { Cuboid } from './iso.ts';

export interface PileProduct extends Size {
  quantity: number;
  /** Position in the order: the pattern it is printed with. */
  position: number;
}

export interface PilePiece extends Cuboid {
  /** Position of its product in the order. */
  product: number;
}

/** The pieces of a product, placed from their own corner, and the room they take together. */
export interface Group extends Cuboid {
  product: number;
  /** How many of them there really are. */
  quantity: number;
  pieces: PilePiece[];
}

/** The most pieces drawn: of all products together, and of one. */
export const MOST_PIECES = 60;
const MOST_OF_ONE = 12;

/** How many pieces are drawn: all of them, or enough for full stacks. */
export const drawnOf = (quantity: number, products: number): number => {
  const most = Math.max(1, Math.min(MOST_OF_ONE, Math.floor(MOST_PIECES / products)));
  return quantity <= most ? quantity : most > 2 ? most - (most % 2) : most;
};

/** Space between two stacks, compared with their short side. */
const APART = 0.16;

/** The ways to stack `count` pieces: all in one row, in two, in three... */
export const waysToStack = ({ length, width, height, quantity, position: product }: PileProduct, count: number): Group[] => {
  // At most twice as high as they are wide: more would look ready to fall.
  const highest = Math.max(1, Math.floor((2 * Math.min(length, width)) / height));
  const stacks = Math.ceil(count / highest);
  const levels = Math.floor(count / stacks);
  const left = count % stacks;
  // Two stacks and one piece left: it lies across both.
  const across = stacks === 2 && left === 1;
  const gap = Math.min(length, width) * APART;
  const piece = (column: number, row: number, level: number): PilePiece =>
    ({ product, x: column * (length + gap), y: row * (width + gap), z: level * height, length, width, height });
  const ways: Group[] = [];
  for (let columns = 1; columns <= stacks; columns++) {
    const rows = Math.ceil(stacks / columns);
    if (columns > 1 && rows === Math.ceil(stacks / (columns - 1))) continue; // as many rows, less full
    const pieces: PilePiece[] = across ? [piece((columns - 1) / 2, (rows - 1) / 2, levels)] : [];
    for (let i = 0; i < stacks; i++) {
      const high = levels + (i < left && !across ? 1 : 0);
      for (let level = 0; level < high; level++) pieces.push(piece(i % columns, Math.floor(i / columns), level));
    }
    ways.push({
      product, quantity, pieces, x: 0, y: 0, z: 0,
      length: columns * (length + gap) - gap,
      width: rows * (width + gap) - gap,
      height: (levels + (left > 0 ? 1 : 0)) * height,
    });
  }
  return ways;
};
