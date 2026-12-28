import { describe, expect, test } from 'vitest';
import { faults } from '../test/planFaults.ts';
import { planBox, rankBoxes, toUnits, canEnter, type OrderLine, type PackingPlan, type BoxSize } from './index.ts';

const cm = (v: number) => toUnits(v, 'cm');
const inch = (v: number) => toUnits(v, 'in');
const box = (l: number, w: number, h: number, u = cm): BoxSize => ({ length: u(l), width: u(w), height: u(h) });
const line = (l: number, w: number, h: number, quantity: number, turned = false, u = cm): OrderLine => ({
  ...box(l, w, h, u), quantity, vertical: turned ? ['height', 'width', 'length'] : ['height'],
});

const check = (order: OrderLine[], size: BoxSize, margin = 0): PackingPlan => {
  const plan = planBox(order, size, margin) as PackingPlan;
  expect(plan).not.toBeNull();
  expect(faults(order, size, margin, plan)).toEqual([]);
  expect(plan.boxes).toBeGreaterThanOrEqual(plan.lowerBound);
  return plan;
};

describe('what just fits goes in', () => {
  test('8 cubes of 15 cm in a 30 cm box', () => {
    expect(check([line(15, 15, 15, 8)], box(30, 30, 30)).boxes).toBe(1);
  });
  test('with a gap at the walls, a product of exactly the size left goes in', () => {
    expect(check([line(29, 19, 9, 1)], box(30, 20, 10), cm(0.5)).boxes).toBe(1);
  });
  test('a product in inches in a box in cm: 10 in = 25.4 cm', () => {
    expect(check([line(10, 10, 10, 1, false, inch)], box(25.4, 25.4, 25.4)).boxes).toBe(1);
  });
  test('a quarter turn on the floor is always tried', () => {
    expect(check([line(30, 40, 10, 1)], box(40, 30, 10)).boxes).toBe(1);
  });
  test('25 cm that someone wrote as 9.843 inches: the 25 cm box still works', () => {
    const typed = line(9.843, 9.843, 9.843, 1, false, inch);
    expect(canEnter(typed, box(25, 25, 25), 0)).toBe(true);
    expect(check([typed], box(25, 25, 25)).fill).toBe(1);
    // A row as well: 10 + 15 cm, or 3.937 + 5.906 inches.
    expect(check([line(3.937, 9.843, 9.843, 1, false, inch), line(5.906, 9.843, 9.843, 1, false, inch)], box(25, 25, 25)).boxes).toBe(1);
    // What is really too big stays out, even by little.
    expect(planBox([line(25.02, 25, 25, 1)], box(25, 25, 25), 0)).toBeNull();
  });
  test('a product that is too big: no plan, and one can tell which', () => {
    expect(planBox([line(10, 10, 10, 1), line(50, 10, 10, 1)], box(40, 30, 30), 0)).toBeNull();
    expect(canEnter(line(50, 10, 10, 1), box(40, 30, 30), 0)).toBe(false);
    expect(canEnter(line(10, 10, 10, 1), box(40, 30, 30), 0)).toBe(true);
  });
  test('a piece thinner than a hair takes no longer than another', () => {
    // A hundred million of them would go in the box: only the one that is ordered counts.
    expect(planBox([line(10, 10, 0.00001, 1, true)], box(10, 10, 1000), 0)).toMatchObject({ boxes: 1, contents: [{ count: 1 }] });
  });
  test('kept upright, a product is never laid on its side', () => {
    const plan = check([line(20, 10, 5, 12)], box(40, 30, 20));
    plan.contents.forEach((c) => c.steps.forEach((s) => expect(s.vertical).toBe('height')));
  });
});

describe('as few boxes as possible', () => {
  test('8 helmets: 4 in a box, turned like a windmill, instead of 2', () => {
    expect(check([line(29, 23, 17, 8, true)], box(40, 40, 30)).boxes).toBe(2);
  });
  test('a pump and 26 pouches in one box', () => {
    expect(check([line(40, 30, 20, 1, true), line(15, 10, 3, 26, true)], box(40, 30, 30)).boxes).toBe(1);
  });
  test('wide thin plates go underneath: one box, not two', () => {
    const order = [line(58, 38, 2, 3), line(20, 20, 15, 12), line(56, 36, 1, 2)];
    expect(check(order, box(60, 40, 40)).boxes).toBe(1);
  });
  test('allowing more ways up never takes more boxes', () => {
    for (const [l, w, h, q] of [[33, 20, 12, 24], [16.5, 9, 5.5, 200], [23, 15.5, 3, 100], [12, 8, 5, 80]]) {
      const fixed = check([line(l, w, h, q)], box(60, 40, 40)).boxes;
      expect(check([line(l, w, h, q, true)], box(60, 40, 40)).boxes).toBeLessThanOrEqual(fixed);
    }
  });
});

describe('common sense', () => {
  test('a big case does not stand on 50 small packs', () => {
    const order = [line(36, 32, 12, 1, true), line(12, 8, 5, 60, true)];
    const plan = check(order, box(50, 40, 30));
    expect(plan.boxes).toBe(1);
    const { items } = plan.contents[0];
    const big = items.find((p) => p.product === 0) as typeof items[0];
    const under = items.filter((p) => p.product === 1 && p.z + p.height === big.z &&
      p.x < big.x + big.length && p.x + p.length > big.x && p.y < big.y + big.width && p.y + p.width > big.y);
    expect(under).toHaveLength(0);
  });
});

describe('turning products over', () => {
  const turned = (plan: PackingPlan) => plan.contents.flatMap(({ steps }) => steps).filter(({ vertical }) => vertical !== 'height').length;
  test('never without a reason: two keyboards and a few cases stay flat', () => {
    const plan = check([line(45, 15, 4, 2, true), line(14, 10, 6, 6, true), line(16.5, 9, 5.5, 6, true)], box(45, 32, 30));
    expect(plan.boxes).toBe(1);
    expect(turned(plan)).toBe(0);
  });
  test('when it saves several steps: twenty books side by side, in one go', () => {
    const plan = check([line(20, 15, 2, 20, true)], box(40, 30, 30));
    expect(plan.contents[0].steps).toHaveLength(1);
    expect(turned(plan)).toBe(1);
  });
  test('when it saves a box', () => {
    expect(check([line(30, 20, 12, 6)], box(40, 30, 20)).boxes).toBe(3);
    expect(check([line(30, 20, 12, 6, true)], box(40, 30, 20)).boxes).toBe(2);
  });
});

describe('the steps', () => {
  test('four identical items on the same level: one step', () => {
    const plan = check([line(20, 15, 10, 4)], box(40, 30, 10));
    expect(plan.contents[0].steps.map((s) => s.count)).toEqual([4]);
  });
  test('a quarter turn does not cut a step: the 4 helmets go in together', () => {
    const plan = check([line(29, 23, 17, 8, true)], box(40, 40, 30));
    plan.contents.forEach((c) => expect(c.steps.map((s) => s.count)).toEqual([4]));
  });
  test('with as many boxes, the simplest plan: 24 shoe boxes, one step per box', () => {
    const plan = check([line(33, 20, 12, 24, true)], box(60, 40, 40));
    plan.contents.forEach((c) => expect(c.steps).toHaveLength(1));
  });
});

describe('reliability', () => {
  test('same order, same answer', () => {
    const order = [line(22, 12, 9, 7, true), line(13, 13, 6, 9, true), line(38, 8, 6, 5, true)];
    expect(planBox(order, box(50, 40, 30), 0)).toEqual(planBox(order, box(50, 40, 30), 0));
  });
  test('a billion pieces: an exact answer, at once', () => {
    const plan = planBox([line(5, 5, 5, 1e9)], box(60, 40, 40), 0) as PackingPlan;
    expect(plan.boxes).toBe(Math.ceil(1e9 / 768));
  });
  test('25 random orders, every plan can be packed', { timeout: 30_000 }, () => {
    let s = 7;
    const random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    const pick = (a: number, b: number) => Math.round((a + random() * (b - a)) * 10) / 10;
    for (let n = 0; n < 25; n++) {
      const size = box(pick(25, 60), pick(20, 40), pick(15, 40));
      const order = Array.from({ length: 1 + Math.floor(random() * 5) }, () =>
        line(pick(5, 18), pick(4, 14), pick(2, 12), 1 + Math.floor(random() * 25), random() < 0.6));
      check(order, size, random() < 0.3 ? cm(0.5) : 0);
    }
  });
});

describe('ranking the boxes', () => {
  test('fewest boxes first, then the smallest', () => {
    const boxes = [box(60, 60, 60), box(30, 20, 20), box(40, 30, 30), box(10, 10, 5)];
    const ranking = rankBoxes([line(20, 15, 10, 8)], boxes, 0);
    expect(ranking.map((r) => [r.index, r.plan.boxes])).toEqual([[2, 1], [0, 1], [1, 2]]);
  });
});
