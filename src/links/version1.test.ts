import { describe, expect, test } from 'vitest';
import { toUnits } from '../packing/units.ts';
import { readVersion1Link, type Version1Offer } from './version1.ts';
// Real links, made with the code of version 1 (December 2026).
import links from './version1.fixture.json';

const cm = (value: number) => toUnits(value, 'cm');

/** Every piece inside the box, none inside another: the axes were read the right way round. */
const wellPlaced = ({ choices }: Version1Offer): boolean =>
  choices.every(({ size, contents }) => size !== null && contents.every(({ items }) => items.every((a, i) =>
    a.x >= -50 && a.y >= -50 && a.z >= -50 &&
    a.x + a.length <= size.length + 50 && a.y + a.width <= size.width + 50 && a.z + a.height <= size.height + 50 &&
    items.every((b, j) => i === j || a.x + a.length <= b.x + 50 || b.x + b.length <= a.x + 50 || a.y + a.width <= b.y + 50 ||
      b.y + b.width <= a.y + 50 || a.z + a.height <= b.z + 50 || b.z + b.height <= a.z + 50))));

describe('links sent with version 1', () => {
  test('compressed: two products, two boxes, prices as typed', () => {
    const offer = readVersion1Link(links.compressed) as Version1Offer;
    expect(offer.unit).toBe('cm');
    expect(offer.products).toMatchObject([{ length: cm(30), quantity: 4 }, { length: cm(20), quantity: 6 }]);
    expect(offer.choices.map(({ name, boxes, price }) => [name, boxes, price])).toEqual([['Carton été 60', 1, '3,90 CHF la pièce'], ['C-4430', 2, '2.10']]);
    expect(offer.choices[1].contents.map(({ repeat, items }) => [repeat, items.length])).toEqual([[1, 4], [1, 6]]);
    expect(offer.choices[0].fill).toBeCloseTo(72 / 96, 5);
    expect(wellPlaced(offer)).toBe(true);
  });
  test('base64url: one product in inches, seven boxes', () => {
    const offer = readVersion1Link(links.base64url) as Version1Offer;
    expect(offer).toMatchObject({ unit: 'in', products: [{ length: toUnits(10, 'in'), quantity: 50 }], choices: [{ name: 'Medium', boxes: 7 }] });
    expect(offer.choices[0].contents.reduce((sum, { repeat }) => sum + repeat, 0)).toBe(7);
    expect(wellPlaced(offer)).toBe(true);
  });
  test('the oldest, with spaces instead of +: no size, no drawing, but the answer is there', () => {
    expect(readVersion1Link(links.plain)).toMatchObject({
      products: [{ quantity: 12 }], choices: [{ name: 'Small >>> box ~?', size: null, boxes: 2, price: '5', contents: [], fill: null }],
    });
  });
  test('the boxes come in the order version 1 showed them: fewest first, then the fullest', () => {
    const solution = (boxName: string, totalBoxesNeeded: number, length: number) =>
      ({ boxName, totalBoxesNeeded, boxDimensions: { length, width: 10, height: 10 }, boxUnit: 'cm' });
    const offer = readVersion1Link(btoa(JSON.stringify({
      products: [{ dimensions: { length: 10, width: 10, height: 10 }, unit: 'cm', quantity: 2 }],
      solutions: [solution('two', 2, 10), solution('roomy', 1, 80), solution('tight', 1, 20), { boxName: 'no size', totalBoxesNeeded: 1 }, solution('half', 1, 40)],
    })));
    expect(offer?.choices.map(({ name }) => name)).toEqual(['tight', 'half', 'roomy', 'no size', 'two']);
  });
});

test('nonsense gives nothing, never an error', () => {
  for (const bad of ['', '~', '~AAAA', 'abc', '%%%', btoa('{}'), btoa('null'), btoa('{"products":[],"solutions":[]}'), btoa('{"products":[{"dimensions":{"length":-1}}],"solutions":[{}]}')]) {
    expect(readVersion1Link(bad)).toBeNull();
  }
});
