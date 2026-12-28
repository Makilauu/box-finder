import { describe, expect, test } from 'vitest';
import { convertDraft, exampleDraft, readyProducts } from '../domain/order.ts';
import { toUnits } from '../packing/units.ts';
import { hiddenShare } from './arrange.ts';
import { shapesToSvg } from './boxDrawing.ts';
import { type Cuboid, faces, isometric } from './iso.ts';
import { drawPile, type Frame, type Pile, pile, type PileProduct } from './pile.ts';

const WIDE: Frame = { width: 576, height: 492 };
const PHONE: Frame = { width: 390, height: 216 };

type Point = [x: number, y: number];
const corners = (points: string): Point[] => points.split(' ').map((point) => point.split(',').map(Number) as Point);

/** Products from their sizes in cm and their quantity. */
const products = (...list: [length: number, width: number, height: number, quantity: number][]): PileProduct[] =>
  list.map(([length, width, height, quantity], position) =>
    ({ position, quantity, length: toUnits(length, 'cm'), width: toUnits(width, 'cm'), height: toUnits(height, 'cm') }));

/** Always the same numbers between 0 and 1, so that a failure can be looked at again. */
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
/** An order as strange as they come: from 1 mm to 3 m. */
const strange = (count: number, seed: number): PileProduct[] => {
  const roll = dice(seed);
  const side = () => 0.1 + 300 * roll() ** 4;
  return products(...Array.from({ length: count }, (): [number, number, number, number] => [side(), side(), side(), Math.ceil(300 * roll() ** 3)]));
};

const inside = (polygon: readonly Point[], [x, y]: Point): boolean =>
  polygon.reduce((odd, [ax, ay], i) => {
    const [bx, by] = polygon[(i + polygon.length - 1) % polygon.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
  }, false);

const outlines = ({ pieces, project }: Pile) => pieces.map((piece) => corners(faces(project, piece).outline));

const drawings: [name: string, order: PileProduct[]][] = [
  ['one product', products([30, 20, 20, 1])],
  ['many of one product', products([30, 20, 10, 450])],
  ['a tube and screws', products([120, 5, 5, 2], [1, 1, 1, 200])],
  ['a panel and bottles', products([200, 100, 2, 3], [8, 8, 30, 6])],
  ...[2, 3, 5, 12, 25, 60, 100].flatMap((count) =>
    [11, 222].map((seed): [string, PileProduct[]] => [`${count} strange products (${seed})`, strange(count, seed)])),
];

describe.each(drawings)('%s', (_, order) => {
  test.each([['a computer', WIDE], ['a phone', PHONE]])('on %s: in the frame, side by side, at most 60 pieces', (__, frame) => {
    const drawn = pile(order, frame);
    for (const [x, y] of outlines(drawn).flat()) {
      expect(x).toBeGreaterThanOrEqual(1);
      expect(x).toBeLessThanOrEqual(frame.width - 1);
      expect(y).toBeGreaterThanOrEqual(1);
      expect(y).toBeLessThanOrEqual(frame.height - 1);
    }
    expect(drawn.pieces.length).toBeLessThanOrEqual(60);
    expect(new Set(drawn.pieces.map(({ product }) => product)).size).toBe(Math.min(60, order.length));

    const touching = (a: Cuboid, b: Cuboid) =>
      a.x < b.x + b.length && b.x < a.x + a.length && a.y < b.y + b.width && b.y < a.y + a.width && a.z < b.z + b.height * 0.999 && b.z < a.z + a.height * 0.999;
    const clashes = drawn.pieces.flatMap((a, i) => drawn.pieces.slice(i + 1).filter((b) => touching(a, b)));
    expect(clashes).toEqual([]);
  });

  test('captions give the real quantity, on free ground', () => {
    const drawn = pile(order, WIDE);
    const shapes = outlines(drawn);
    for (const { product, text, x, y, size } of drawn.captions) {
      expect(text).toBe(`×${order[product].quantity}`);
      const half = text.length * size * 0.25;
      for (const point of [[x, y], [x - half, y], [x + half, y], [x, y - size * 0.7], [x - half, y - size * 0.7], [x + half, y - size * 0.7]] as Point[]) {
        expect(point[0] > 0 && point[0] < WIDE.width && point[1] > 0 && point[1] < WIDE.height).toBe(true);
        expect(shapes.some((shape) => inside(shape, point))).toBe(false);
      }
    }
    const whole = order.filter(({ quantity, position }) => drawn.pieces.filter(({ product }) => product === position).length === quantity);
    expect(drawn.captions.some(({ product }) => whole.some(({ position }) => position === product))).toBe(false);
  });
});

test('nobody is entirely hidden behind the others', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const drawn = pile(strange(8, seed), WIDE);
    const shapes = outlines(drawn);
    const seen = new Set(drawn.pieces.filter((piece, i) => {
      const face = faces(drawn.project, piece);
      return [face.top, face.left, face.right].some((points) => {
        const around = corners(points);
        const middle: Point = [around.reduce((sum, [x]) => sum + x, 0) / 4, around.reduce((sum, [, y]) => sum + y, 0) / 4];
        return !shapes.slice(i + 1).some((later) => inside(later, middle));
      });
    }).map(({ product }) => product));
    expect(seen.size).toBe(8);
  }
});

describe('the ready example looks like the approved picture', () => {
  const order = readyProducts(exampleDraft('cm'));
  /** Middle of a product on the screen, and how low it stands. */
  const place = (drawn: Pile, product: number) => {
    const points = drawn.pieces.flatMap((piece, i) => (piece.product === product ? outlines(drawn)[i] : []));
    return { middle: points.reduce((sum, [x]) => sum + x, 0) / points.length, foot: Math.max(...points.map(([, y]) => y)), top: Math.min(...points.map(([, y]) => y)) };
  };
  test.each([['a computer', WIDE], ['a phone', PHONE]])('on %s: valves at the back, filters on their right, hoses on the left, seals in front', (_, frame) => {
    const drawn = pile(order, frame);
    expect(drawn.pieces).toHaveLength(17);
    expect(drawn.captions).toEqual([]);
    const [valve, filter, hose, seal] = [0, 1, 2, 3].map((product) => place(drawn, product));
    expect(valve.top).toBeLessThan(Math.min(filter.top, hose.top, seal.top));
    expect(filter.middle).toBeGreaterThan(valve.middle);
    expect(hose.middle).toBeLessThan(valve.middle);
    expect(seal.foot).toBeGreaterThan(Math.max(valve.foot, hose.foot));
    expect(seal.middle > hose.middle && seal.middle < filter.middle).toBe(true);
  });
  test('three tubes: two on the ground and one across', () => {
    const tubes = pile(order, WIDE).pieces.filter(({ product }) => product === 2).sort((a, b) => a.z - b.z || a.y - b.y);
    expect(tubes.map(({ z }) => z > 0)).toEqual([false, false, true]);
    expect(tubes[2].y).toBeCloseTo((tubes[0].y + tubes[1].y) / 2, 0);
  });
});

describe('sizes that would not look good', () => {
  const widthOf = (drawn: Pile, product: number) => {
    const first = drawn.pieces.findIndex((piece) => piece.product === product);
    const xs = outlines(drawn)[first].map(([x]) => x);
    return Math.max(...xs) - Math.min(...xs);
  };
  test('screws next to a long tube can still be seen', () => {
    expect(widthOf(pile(products([120, 5, 5, 1], [1, 1, 1, 200]), WIDE), 1)).toBeGreaterThan(9);
    expect(widthOf(pile(products([600, 5, 5, 1], [0.3, 0.3, 0.3, 200]), PHONE), 1)).toBeGreaterThan(9);
  });
  test('one box alone does not fill the whole frame', () => {
    expect(widthOf(pile(products([30, 20, 20, 1]), WIDE), 0)).toBeLessThan(WIDE.width * 0.6);
  });
});

test('the same order always gives the same picture, whatever the unit', () => {
  const draft = exampleDraft('cm');
  expect(drawPile(readyProducts(convertDraft(draft, 'in', 'en')), WIDE)).toEqual(drawPile(readyProducts(draft), WIDE));
});

test('nothing to pack, nothing to draw', () => {
  expect(drawPile([], WIDE)).toEqual([]);
});

test('numbers from five products on, as in the drawings of boxes', () => {
  const numbers = (count: number) => drawPile(products(...Array.from({ length: count }, (): [number, number, number, number] => [20, 20, 20, 1])), WIDE)
    .flatMap((shape) => (shape.kind === 'number' ? [shape.text] : [])).sort();
  expect(numbers(4)).toEqual([]);
  expect(numbers(5)).toEqual(['1', '2', '3', '4', '5']);
  expect(shapesToSvg(drawPile(strange(30, 4), PHONE))).not.toMatch(/NaN|undefined|Infinity/);
});

test('the share hidden by another cuboid is exact', () => {
  const roll = dice(42);
  const cuboid = (from: number): Cuboid => ({ x: from + 20 * roll(), y: from + 20 * roll(), z: 0, length: 5 + 30 * roll(), width: 5 + 30 * roll(), height: 5 + 30 * roll() });
  const project = isometric(1, 0, 0);
  for (let i = 0; i < 12; i++) {
    const [back, front] = [cuboid(0), cuboid(25)];
    const [behind, before] = [back, front].map((c) => corners(faces(project, c).outline));
    let [all, hidden] = [0, 0];
    for (let x = -80; x < 80; x += 0.5) {
      for (let y = -80; y < 120; y += 0.5) {
        if (!inside(behind, [x, y])) continue;
        all++;
        if (inside(before, [x, y])) hidden++;
      }
    }
    expect(hiddenShare(back, front)).toBeCloseTo(hidden / all, 1);
  }
});
