import { beforeEach, describe, expect, test, vi } from 'vitest';
import { dot, type Triple } from '../drawing/maths.ts';
import type { Eye } from '../drawing/badges.ts';
import type { SceneContent, SceneItem } from './content.ts';
import { createNumbers } from './numbers.ts';
import { axesOf, VIEW_ANGLES } from './camera.ts';

/** A box of 40 cm seen from its corner, ten pixels per centimetre. */
const middle: Triple = [20, 20, 20];
const axes = axesOf(VIEW_ANGLES['3d']);
const eye: Eye = { ...axes, scale: 10, x: dot(middle, axes.right), y: dot(middle, axes.up), width: 1000, height: 1000 };

const cube = (product: number, x: number, y: number, z: number, side = 20): SceneItem =>
  ({ product, from: [x, y, z], to: [x + side, y + side, z + side] });
const contentOf = (items: SceneItem[], steps: number[][]): SceneContent =>
  ({ box: { length: 40, width: 40, height: 40 }, items, steps, tallest: 20, numbered: true });

/** What is given to the graphics card: the numbers in the box, from the first step to the last, and the one on its way. */
const numbersOf = (content: SceneContent) => {
  const { geometry, place } = createNumbers(content, { fontFamily: 'Archivo', onDigits: () => undefined });
  return (packed: number, lift = 60) => {
    place(packed, lift, eye, 1);
    const read = (name: string, i: number) => {
      const { array, itemSize } = geometry.getAttribute(name);
      return [...array.slice(i * itemSize, (i + 1) * itemSize)];
    };
    const all = Array.from({ length: geometry.instanceCount }, (_, i) =>
      ({ center: read('iCenter', i), normal: read('iNormal', i), cell: read('iCell', i), coming: read('iComing', i)[0] === 1 }));
    return { inTheBox: all.filter(({ coming }) => !coming).reverse(), onItsWay: all.filter(({ coming }) => coming) };
  };
};

beforeEach(() => {
  // Without a graphics card, the letters themselves do not matter here.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillText: () => undefined } as unknown as RenderingContext);
});

describe('the numbers of the products', () => {
  const three = contentOf([cube(0, 0, 0, 0), cube(6, 20, 0, 0), cube(0, 0, 0, 20)], [[0], [1], [2]]);

  test('one for each step in the box, and one on the step on its way', () => {
    const at = numbersOf(three);
    const count = (packed: number) => {
      const { inTheBox, onItsWay } = at(packed);
      return [inTheBox.length, onItsWay.length];
    };
    expect(count(0)).toEqual([0, 1]);
    expect(count(2)).toEqual([2, 1]);
    expect(count(3)).toEqual([3, 0]);
  });

  test('the same number for the same product, another one for the product with the same pattern', () => {
    const [first, seventh, firstAgain] = numbersOf(three)(3).inTheBox;
    expect(firstAgain.cell).toEqual(first.cell);
    expect(seventh.cell).not.toEqual(first.cell);
  });

  test('not where the next step is about to land: it would be under the arrow, then covered', () => {
    const at = numbersOf(contentOf([cube(0, 20, 0, 20), cube(1, 20, 20, 20)], [[0], [1]]));
    const { inTheBox: [below], onItsWay: [above] } = at(1);
    expect(above.normal).toEqual([0, 1, 0]);
    expect(below.normal).toEqual([0, 0, 1]);
    // Once the step has landed, the number does not have to move.
    expect(at(2).inTheBox[0]).toEqual(below);
  });

  test('nor behind the step that waits above the box', () => {
    // Two pieces of a product at the back; the step waits in front of the nearest one, as seen from the corner.
    const content = contentOf([cube(0, 0, 0, 0, 10), cube(0, 20, 0, 0, 10), cube(1, 30, 0, 10, 10)], [[0, 1], [2]]);
    expect(numbersOf(content)(1, 200).inTheBox[0].center).toEqual([25, 10, 5]);
    expect(numbersOf(content)(1, 10).inTheBox[0].center).toEqual([5, 10, 5]);
  });

  test('when there are too many of them, the step on its way keeps its own', () => {
    const side = 2.5;
    const items = Array.from({ length: 257 }, (_, i) => cube(i % 7, (i % 16) * side, 0, Math.floor(i / 16) * side, side));
    const { inTheBox, onItsWay } = numbersOf(contentOf(items, items.map((_, i) => [i])))(256);
    expect(onItsWay).toHaveLength(1);
    expect(inTheBox).toHaveLength(199);
  });
});
