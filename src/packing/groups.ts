import type { PackedBox, PlacedItem } from './types.ts';

/** Boxes of a shipment filled the same way, and their place among all: "boxes 2 to 20". */
export interface BoxGroup {
  packed: PackedBox;
  /** First and last of them, from 1. */
  from: number;
  to: number;
}

export const groupsOf = (contents: readonly PackedBox[]): BoxGroup[] => {
  let from = 1;
  return contents.map((packed) => {
    const group = { packed, from, to: from + packed.repeat - 1 };
    from += packed.repeat;
    return group;
  });
};

/** The pieces that go in together, step by step. With thousands of them, a step only knows how many it has: its list is empty. */
export const piecesByStep = ({ items, steps }: Pick<PackedBox, 'items' | 'steps'>): PlacedItem[][] =>
  steps.map((step) => step.items.map((position) => items[position]));
