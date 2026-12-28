import { describe, expect, test } from 'vitest';
import { axesOf } from '../scene3d/camera.ts';
import { dot, type Triple } from './maths.ts';
import { type Block, coverOf, type Eye, findBadge, LARGEST, SMALLEST } from './badges.ts';

const DEGREE = Math.PI / 180;
/** Ten pixels per centimetre, a picture of 1000 × 1000 around the middle of a 40 cm box. */
const eyeAt = (azimuth: number, elevation: number, scale = 10): Eye => {
  const axes = axesOf({ azimuth: azimuth * DEGREE, elevation: elevation * DEGREE });
  const middle: Triple = [20, 20, 20];
  return { ...axes, scale, x: dot(middle, axes.right), y: dot(middle, axes.up), width: 1000, height: 1000 };
};
const corner = eyeAt(45, 35);
const front = eyeAt(0, 0);
const above = eyeAt(0, 90);

const cube = (x: number, y: number, z: number, side = 10): Block => ({ from: [x, y, z], to: [x + side, y + side, z + side] });
/** `others`: what else is in the box. */
const find = (items: Block[], others: Block[] = [], eye = corner, keep?: number) =>
  findBadge(items, coverOf([items, others], eye), eye, keep);

describe('the item that carries the number', () => {
  test('is the nearest one, on its top', () => {
    const items = [cube(0, 0, 0), cube(10, 0, 0), cube(10, 0, 10)];
    expect(find(items)).toMatchObject({ item: 2, normal: [0, 1, 0], center: [15, 10, 15] });
  });

  test('another one takes over when something stands on it', () => {
    const items = [cube(-10, 0, 10), cube(10, 0, 10)];
    expect(find(items, [cube(10, 10, 10)])).toMatchObject({ item: 0, normal: [0, 1, 0] });
  });

  test('its side does when no top can be seen: covered, or behind a tall neighbour', () => {
    const items = [cube(0, 0, 0), cube(10, 0, 10)];
    expect(find(items, [cube(10, 10, 10)])).toMatchObject({ item: 1, normal: [0, 0, 1] });
  });

  test('there is none when nothing can be seen of the product', () => {
    const wall = [cube(0, 10, 0), cube(10, 0, 0), cube(0, 0, 10), cube(10, 10, 10), cube(10, 10, 0), cube(0, 10, 10), cube(10, 0, 10)];
    expect(find([cube(0, 0, 0)], wall)).toBeNull();
  });

  test('from the front the number is on the front, from above on the top', () => {
    expect(find([cube(0, 0, 0)], [], front)?.normal).toEqual([0, 0, 1]);
    expect(find([cube(0, 0, 0)], [], above)?.normal).toEqual([0, 1, 0]);
  });

  test('from the back and from the left, on the face that looks this way', () => {
    expect(find([cube(0, 0, 0)], [], eyeAt(180, 0))?.normal).toEqual([0, 0, -1]);
    expect(find([cube(0, 0, 0)], [], eyeAt(270, 0))?.normal).toEqual([-1, 0, 0]);
  });
});

describe('the size of the badge', () => {
  test('fits in the face', () => {
    expect(find([cube(0, 0, 0)])?.radius).toBe(LARGEST);
    // A 3 cm cube seen from a corner: its top is a diamond 21 pixels high.
    const radius = find([cube(0, 0, 0, 3)])?.radius as number;
    expect(radius).toBeGreaterThanOrEqual(SMALLEST);
    expect(radius).toBeLessThan(10.6);
  });

  test('too small to read: no badge, until one comes closer', () => {
    expect(find([cube(18, 18, 18, 1)])).toBeNull();
    expect(find([cube(18, 18, 18, 1)], [], eyeAt(45, 35, 40))).not.toBeNull();
  });
});

describe('while the box turns', () => {
  test('the number stays on its item for as long as it can be read there', () => {
    const items = [cube(0, 0, 0), cube(20, 0, 20)];
    expect(find(items, [], corner, 0)?.item).toBe(0);
    expect(find(items, [cube(0, 10, 0)], above, 0)?.item).toBe(1);
  });

  test('out of the picture, it moves to an item that is in it', () => {
    const onTheFirst = { ...eyeAt(45, 35, 60), x: 0, y: 8 };
    expect(find([cube(0, 0, 0), cube(30, 0, 30)], [], onTheFirst, 1)?.item).toBe(0);
  });
});

test('among thousands of items, a point is only compared with those around it on the screen', () => {
  let reads = 0;
  const blocks = Array.from({ length: 5000 }, (_, i): Block => {
    const { from, to } = cube((i % 20) * 2, Math.floor(i / 400) * 2, (Math.floor(i / 20) % 20) * 2, 2);
    return { get from() { reads++; return from; }, to };
  });
  const isHidden = coverOf([blocks], corner);
  expect(reads).toBe(0);
  isHidden([0, 0, 0]); // sorts them all, once
  reads = 0;
  expect(isHidden([21, 0, 21])).toBe(true);
  expect(isHidden([39, 30, 39])).toBe(false);
  expect(reads).toBeLessThan(blocks.length);
});
