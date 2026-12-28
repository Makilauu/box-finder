import { decodeQR } from 'qr/decode.js';
import { describe, expect, test } from 'vitest';
import { piecesByStep } from '../packing/groups.ts';
import { planBox, toUnits } from '../packing/index.ts';
import { drawBox, type Shape, shapesToSvg } from './boxDrawing.ts';
import { type Contents, drawGroup, groupHeight, groupScale } from './groupDrawing.ts';
import { backToFront, type Cuboid, faces, visibleOnly } from './iso.ts';
import { PATTERNS } from './patterns.ts';
import { qrPath } from './qr.ts';
import { monoDefs, patternDefs, skinOf } from './skins.ts';

type Point = [number, number];
const cm = (value: number) => toUnits(value, 'cm');
/** All the corners of a drawing. */
const cornersOf = (shapes: readonly Shape[]) => shapes.flatMap((shape) => ('points' in shape ? shape.points.split(' ').map((point) => point.split(',').map(Number)) : []));
const piece = (x: number, y: number, z: number, length = 10, width = 10, height = 10): Cuboid => ({ x, y, z, length, width, height });
const box = { length: cm(60), width: cm(40), height: cm(40) };

describe('painting order', () => {
  test('what is in front, on the right or above comes last', () => {
    const [back, right, front, top] = [piece(0, 0, 0), piece(10, 0, 0), piece(0, 10, 0), piece(0, 0, 10)];
    const order = backToFront([top, front, right, back]);
    expect(order[0]).toBe(back);
    expect(order).toHaveLength(4);
  });
  test('four long pieces around a hole: no endless loop, nothing lost', () => {
    const ring = [piece(0, 0, 0, 20, 10, 10), piece(20, 0, 0, 10, 20, 10), piece(10, 20, 0, 20, 10, 10), piece(0, 10, 0, 10, 20, 10)];
    expect(new Set(backToFront(ring)).size).toBe(4);
  });
});

test('pieces nobody can see are not drawn: only the outside of a full cube remains', () => {
  const cube = Array.from({ length: 1000 }, (_, i) => piece((i % 10) * 10, (Math.floor(i / 10) % 10) * 10, Math.floor(i / 100) * 10));
  expect(visibleOnly(cube)).toHaveLength(271);
});

describe('a box in a frame', () => {
  test('nothing is cut, flaps included', () => {
    for (const size of [box, { length: cm(120), width: cm(20), height: cm(10) }, { length: cm(20), width: cm(80), height: cm(100) }]) {
      const corners = cornersOf(drawBox(size, [], { width: 400, height: 400, line: 4 }).shapes);
      const [across, down] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
      expect(Math.min(...across, ...down)).toBeGreaterThanOrEqual(3.9);
      expect(Math.max(...across, ...down)).toBeLessThanOrEqual(396.1);
    }
  });
});

describe('the drawing', () => {
  const order = [{ length: cm(30), width: cm(20), height: cm(20), quantity: 4, vertical: ['height' as const] }];
  const items = planBox(order, box, 0)?.contents[0].items ?? [];
  test('each piece has its three faces', () => {
    const { shapes } = drawBox(box, items, { width: 300, height: 300 });
    expect(shapes.filter((shape) => shape.kind === 'polygon')).toHaveLength(5 + 3 * 4);
    expect(shapesToSvg(shapes)).not.toMatch(/NaN|undefined/);
  });
  test('a number is always on a piece of its product that one can see', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ length: cm(12 + 3 * (i % 4)), width: cm(8 + 2 * (i % 3)), height: cm(5 + i), quantity: 3, vertical: ['height' as const] }));
    const [first] = planBox(nine, box, 0)?.contents ?? [];
    const numbered = piecesByStep(first);
    const { shapes, project } = drawBox(box, first.items, { width: 600, height: 600, numbered });
    const isIn = ([x, y]: Point, corners: Point[]) => corners.every(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length];
      return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
    });
    const painted = backToFront(first.items).flatMap((item) => {
      const { top, left, right } = faces(project, item);
      return [top, left, right].map((face) => ({ product: item.product, corners: face.split(' ').map((corner) => corner.split(',').map(Number) as Point) }));
    });
    const numbers = shapes.flatMap((shape) => (shape.kind === 'number' ? [shape] : []));
    expect(numbers.length).toBeGreaterThan(5);
    for (const { x, y, text } of numbers) expect(painted.findLast(({ corners }) => isIn([x, y], corners) || isIn([x, y], [...corners].reverse()))?.product).toBe(Number(text) - 1);
    expect(drawBox(box, first.items, { width: 600, height: 600 }).shapes.some((shape) => shape.kind === 'number')).toBe(false);
  });
  test('every pattern used is defined', () => {
    const defs = patternDefs() + monoDefs();
    PATTERNS.forEach((_, product) => {
      const known = (fill: string) => /^#([0-9a-f]{3}){1,2}$/.test(fill) || defs.includes(`id="${fill.slice(5, -1)}"`);
      expect([...skinOf(product).faces, ...skinOf(product, true).faces].filter((fill) => !known(fill))).toEqual([]);
    });
  });
});

describe('thousands of small pieces', () => {
  const floor = (side: number, layers = 1) => Array.from({ length: side * side * layers }, (_, i) => ({
    product: 0, x: (i % side) * 10, y: Math.floor((i % (side * side)) / side) * 10, z: Math.floor(i / (side * side)) * 10, length: 10, width: 10, height: 10,
  }));

  test('are painted from the back to the front, each after those it hides', () => {
    const pieces = floor(12, 3).reverse();
    const order = backToFront(pieces);
    const place = new Map(order.map(({ x, y, z }, i) => [`${x},${y},${z}`, i]));
    expect(order).toHaveLength(pieces.length);
    const wrong = order.filter(({ x, y, z }, i) => [[x + 10, y, z], [x, y + 10, z], [x, y, z + 10]].some((next) => (place.get(next.join()) ?? Infinity) < i));
    expect(wrong).toEqual([]);
  });

  test('beyond what one can tell apart, a layer becomes one block', () => {
    const { shapes } = drawBox({ length: 600, width: 600, height: 50 }, floor(60), { width: 600, height: 600 });
    // The box itself, and the three faces of a single block.
    expect(shapes.length).toBeLessThan(20);
    expect(drawBox({ length: 400, width: 400, height: 50 }, floor(40), { width: 600, height: 600 }).shapes.length).toBeGreaterThan(1600 * 3);
  });
});

test('a QR code says what was put in it', () => {
  const address = 'https://boxfinder.borowiec.ch/shared#o1abcDEF_-123';
  const { side, path } = qrPath(address)!;
  // Paint the path on a small picture, four pixels per square with a white margin, and read it back.
  const width = (side + 8) * 4;
  const data = new Uint8Array(width * width * 4).fill(255);
  for (const [, x, y, run] of path.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    for (let py = (Number(y) + 4) * 4; py < (Number(y) + 5) * 4; py++) {
      for (let px = (Number(x) + 4) * 4; px < (Number(x) + 4 + Number(run)) * 4; px++) data.fill(0, (py * width + px) * 4, (py * width + px) * 4 + 3);
    }
  }
  expect(decodeQR({ width, height: width, data })).toBe(address);
});

test('no QR code rather than a failure when the address is too long', () => {
  expect(qrPath('x'.repeat(2331))?.side).toBe(177);
  expect(qrPath('x'.repeat(2332))).toBeNull();
});

describe('several boxes side by side', () => {
  const content = (repeat: number) => ({ repeat, items: [] });
  const words = (contents: Contents) =>
    drawGroup(box, contents, { width: 300, height: 200 }).flatMap((shape) => (shape.kind === 'caption' ? [shape.text] : []));
  test('three at most, the others are counted', () => {
    expect(words([content(1)])).toEqual([]);
    expect(words([content(20), content(8), content(1)])).toEqual(['×20', '×8']);
    expect(words([content(20), content(8), content(1), content(4), content(1)])).toEqual(['×20', '×8', '+5']);
    expect(words([content(20), content(8), content(3), content(6)])).toEqual(['×20', '×8', '+8']);
  });
  test('captions of many figures stay apart, and inside the frame', () => {
    const large = { length: cm(120), width: cm(80), height: cm(80) };
    for (const [repeats, size, caption] of [[[130, 200, 274], box, 28], [[1200, 45000, 999], box, 28], [[12, 8, 7], large, 18]] as const) {
      const shapes = drawGroup(size, repeats.map(content), { width: 230, height: 200, caption, maxScale: 0.000003 });
      const spans = shapes.flatMap((shape) => (shape.kind === 'caption' ? [[shape.x - shape.text.length * shape.size * 0.33, shape.x + shape.text.length * shape.size * 0.33]] : []));
      expect(spans).toHaveLength(3);
      const edges = [0, ...spans.flat(), 230];
      expect(edges.every((edge, i) => i === 0 || edge > edges[i - 1])).toBe(true);
    }
  });
  test('a frame as tall as the group: nothing is cut, and nothing is left empty above', () => {
    const height = groupHeight(box, [content(2)], groupScale(box, [content(2)], { width: 120, height: 900 }));
    const heights = cornersOf(drawGroup(box, [content(2)], { width: 120, height })).map(([, y]) => y);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
    expect(Math.min(...heights)).toBeLessThan(12);
  });
  test('larger captions take their room from the boxes', () => {
    const bottom = (caption: number) => {
      const shapes = drawGroup(box, [content(2)], { width: 300, height: 200, caption });
      return Math.max(...shapes.flatMap((shape) => ('points' in shape ? shape.points.split(' ').map((point) => Number(point.split(',')[1])) : [])));
    };
    expect(bottom(26)).toBeLessThanOrEqual(200 - 26);
    expect(bottom(26)).toBeLessThan(bottom(18));
  });
  test('stay inside their frame', () => {
    const shapes = drawGroup(box, [content(2), content(1), content(1)], { width: 300, height: 200 });
    const corners = cornersOf(shapes);
    expect(Math.min(...corners.map(([x]) => x))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...corners.map(([x]) => x))).toBeLessThanOrEqual(300);
    expect(Math.min(...corners.map(([, y]) => y))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...corners.map(([, y]) => y))).toBeLessThanOrEqual(200);
  });
});

test('the patterns of a label are in pure black and white', () => {
  expect(monoDefs().match(/#[0-9a-f]{3,6}/g)?.every((color) => color === '#000' || color === '#fff')).toBe(true);
});
