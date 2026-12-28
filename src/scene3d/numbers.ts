// The numbers of the products, written on the items: patterns start again after the last one, numbers do not. Each
// step carries its own once, for as long as it can be seen, so that no group is left without a name.
import type { CanvasTexture } from 'three';
import { type Block, coverOf, type Eye, findBadge, LARGEST } from '../drawing/badges.ts';
import { badgeGeometry, type PlacedBadge } from './geometry.ts';
import { writeNumbers } from './lettering.ts';
import type { SceneContent } from './content.ts';

/** More numbers than this would hide the box. */
const MOST = 200;
const nothing = (): boolean => false;

const raise = ({ from, to }: Block, lift: number): Block =>
  ({ from: [from[0], from[1] + lift, from[2]], to: [to[0], to[1] + lift, to[2]] });

interface Options {
  fontFamily: string;
  /** Called with the picture of the digits, each time it is written. */
  onDigits: (texture: CanvasTexture, cells: number) => void;
}

export const createNumbers = ({ items, steps }: SceneContent, { fontFamily, onDigits }: Options) => {
  const blocks = steps.map((step) => step.map((item) => items[item]));
  const products = [...new Set(items.map(({ product }) => product))];
  const { geometry, place } = badgeGeometry(Math.min(steps.length + 1, MOST));
  /** For each step, the item that has the number. */
  const keepers: (number | undefined)[] = [];
  let digits: ReturnType<typeof writeNumbers> | null = null;
  let writtenFor = 0;

  const write = (ratio: number): ReturnType<typeof writeNumbers> => {
    digits?.texture.dispose();
    digits = writeNumbers(products.map((product) => product + 1), Math.ceil(2 * LARGEST * ratio), fontFamily);
    writtenFor = ratio;
    onDigits(digits.texture, digits.cells);
    return digits;
  };

  return {
    geometry,
    /**
     * `packed`: how many steps are in the box. The next one is on its way and waits `lift` above its place.
     * `ratio`: pixels of the screen in one of the page.
     */
    place: (packed: number, lift: number, eye: Eye, ratio: number): void => {
      const { cells } = digits && ratio === writtenFor ? digits : write(ratio);
      const next = blocks[packed] ?? [];
      // What the next step hides while it waits, and what it is about to cover, are no places for a number.
      const isHidden = coverOf([...blocks.slice(0, packed), next, next.map((block) => raise(block, lift))], eye);
      const badges = blocks.slice(0, packed + 1).flatMap((step, i): PlacedBadge[] => {
        const coming = i === packed;
        const found = findBadge(step, coming ? nothing : isHidden, eye, keepers[i]);
        if (!found) return [];
        keepers[i] = found.item;
        const cell = products.indexOf(items[steps[i][0]].product);
        return [{ ...found, cell: [cell % cells, Math.floor(cell / cells)], coming }];
      });
      place(badges.reverse(), ratio); // the last steps first: with too many numbers, those at the bottom go
    },
    /** The font has arrived: the digits have to be written again. */
    forget: (): void => {
      writtenFor = 0;
    },
    dispose: (): void => digits?.texture.dispose(),
  };
};

export type Numbers = ReturnType<typeof createNumbers>;
