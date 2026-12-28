// What the 3D scene shows, and how it comes from the engine.
//
// The scene has the axes of Three.js: x to the right along the length of the box, y upwards, z towards its front.
// Its unit is the centimetre, which suits a graphics card better than the millions of the engine.
import type { Size } from '../domain/types.ts';
import type { Block } from '../drawing/badges.ts';
import type { PackedBox, PlacedItem } from '../packing/types.ts';
import { UNITS_PER } from '../packing/units.ts';

export interface SceneBox {
  length: number;
  width: number;
  height: number;
}

export interface SceneItem extends Block {
  /** Position of the product in the order: it gives the print pattern and the number. */
  product: number;
}

export interface SceneContent {
  box: SceneBox;
  items: readonly SceneItem[];
  /** In packing order. A step is made of items that go in together: their positions in the list. */
  steps: readonly (readonly number[])[];
  /** Height of the tallest item to make room for: the same for several boxes, so that the scale does not jump. */
  tallest: number;
  /** Write the number of each product on its items. */
  numbered: boolean;
}

interface Options {
  /** Height of the tallest item of all the boxes shown one after the other, in units of the engine. */
  tallest?: number;
  numbered?: boolean;
}

const cm = (units: number): number => units / UNITS_PER.cm;

// The corners are converted as they are, never added up: two items that touch keep exactly the same side.
const blockOf = ({ x, y, z, length, width, height }: PlacedItem): Block => ({
  from: [cm(x), cm(z), cm(y)],
  to: [cm(x + length), cm(z + height), cm(y + width)],
});

export const sceneContent = (
  { length, width, height }: Size,
  { items, steps }: Pick<PackedBox, 'items' | 'steps'>,
  { tallest = 0, numbered = false }: Options = {},
): SceneContent => ({
  box: { length: cm(length), width: cm(width), height: cm(height) },
  items: items.map((item) => ({ product: item.product, ...blockOf(item) })),
  steps: steps.map((step) => step.items),
  tallest: cm(tallest),
  numbered,
});
