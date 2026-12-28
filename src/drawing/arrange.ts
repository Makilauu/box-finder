// Places the products on the ground like people on a photo: the tall ones at
// the back, everyone visible, and the whole picture as large as possible.
import type { Cuboid } from './iso.ts';
import type { Group } from './stacks.ts';

/** Sum of a slope that rises from 0 and stops at `most`. */
const underSlope = (to: number, most: number): number => (to <= 0 ? 0 : to <= most ? (to * to) / 2 : most * (to - most / 2));

/**
 * Share of `back` that `front` hides, seen from the corner. Exact: on the
 * screen, a cuboid is what three pairs of parallel lines leave between them
 * (x - z, y - z and x - y), and so is what two of them have in common.
 */
export const hiddenShare = (back: Cuboid, front: Cuboid): number => {
  if (front.x + front.length <= back.x || front.y + front.width <= back.y) return 0;
  const left = Math.max(back.x - back.height, front.x - front.height);
  const right = Math.min(back.x + back.length, front.x + front.length);
  const low = Math.max(back.y - back.height, front.y - front.height);
  const high = Math.min(back.y + back.width, front.y + front.width);
  const from = Math.max(back.x - back.y - back.width, front.x - front.y - front.width);
  const to = Math.min(back.x + back.length - back.y, front.x + front.length - front.y);
  if (right <= left || high <= low || to <= from) return 0;
  const until = (line: number) => underSlope(high + line - left, right - left) - underSlope(low + line - left, right - left);
  return (until(to) - until(from)) / (back.length * back.width + back.length * back.height + back.width * back.height);
};

/** Edges of a picture on the screen, at scale 1, seen from the corner. */
export interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const COS30 = Math.sqrt(3) / 2;
const NOTHING: Edges = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };

const widen = (edges: Edges, { x, y, length, width, height }: Cuboid): Edges => ({
  left: Math.min(edges.left, (x - y - width) * COS30),
  right: Math.max(edges.right, (x + length - y) * COS30),
  top: Math.min(edges.top, (x + y) / 2 - height),
  bottom: Math.max(edges.bottom, (x + length + y + width) / 2),
});

/** Places where a group can stand: against the back walls, or just in front of or beside those already there. */
const spots = ({ length, width }: Group, placed: readonly Group[], gap: number): [x: number, y: number][] => {
  const found: [number, number][] = [];
  for (const x of new Set([0, ...placed.flatMap((g) => [g.x, g.x + g.length + gap, g.x + g.length - length])])) {
    if (x < 0) continue;
    let y = 0;
    for (const g of placed) if (g.x < x + length + gap && x < g.x + g.length + gap) y = Math.max(y, g.y + g.width + gap);
    found.push([x, y]);
  }
  for (const y of new Set([0, ...placed.flatMap((g) => [g.y, g.y + g.width + gap, g.y + g.width - width])])) {
    if (y < 0) continue;
    let x = 0;
    for (const g of placed) if (g.y < y + width + gap && y < g.y + g.width + gap) x = Math.max(x, g.x + g.length + gap);
    found.push([x, y]);
  }
  return found;
};

export interface Arrangement {
  groups: Group[];
  edges: Edges;
}

/** Proportions of the picture wanted. */
interface Shape {
  width: number;
  height: number;
}

interface Attempt extends Arrangement {
  /** For each group, the share of it that the others hide. */
  hidden: number[];
  /** What the hidden parts cost. */
  loss: number;
  /** With the size of the picture: the lower, the better. */
  cost: number;
}

/** Space between two groups, compared with the ground they all cover. */
const APART = 0.085;
/** How much a hidden part counts, compared with the size of the picture. */
const HIDING = 4;
/** Arrangements that go on side by side: 24 with a few products, one with a crowd. It must follow the typing. */
const attemptsFor = (products: number): number => Math.max(1, Math.min(24, Math.round(1800 / products ** 2)));

/** The same picture with one group more, or null when it costs as much as `limit`. */
const withGroup = ({ groups, edges: before, hidden, loss: known }: Attempt, group: Group, shape: Shape, limit: number): Attempt | null => {
  const edges = widen(before, group);
  const size = Math.log(Math.max((edges.right - edges.left) / shape.width, (edges.bottom - edges.top) / shape.height));
  if (size + known >= limit) return null;
  let loss = known;
  let own = 0;
  const more = groups.map((other, i) => {
    own += hiddenShare(group, other);
    const share = hiddenShare(other, group);
    // The square: a corner hidden is nothing, half of a product is a lot.
    loss += HIDING * share * (2 * hidden[i] + share);
    return share;
  });
  loss += HIDING * own ** 2;
  const cost = size + loss;
  if (cost >= limit) return null;
  return { groups: [...groups, group], edges, hidden: [...hidden.map((share, i) => share + more[i]), own], loss, cost };
};

/**
 * Finds a place for each group, the tallest first. `products` holds the ways
 * to stack each of them. Several arrangements go on side by side: the best
 * one with three groups is often not the best one with six.
 */
export const arrange = (products: readonly Group[][], shape: Shape): Arrangement => {
  const gap = Math.sqrt(products.reduce((sum, [{ length, width }]) => sum + length * width, 0)) * APART;
  const most = attemptsFor(products.length);
  let attempts: Attempt[] = [{ groups: [], edges: NOTHING, hidden: [], loss: 0, cost: 0 }];
  for (const ways of [...products].sort(([a], [b]) => b.height - a.height || b.length * b.width - a.length * a.width)) {
    const next: Attempt[] = [];
    const consider = (attempt: Attempt, way: Group) => {
      for (const [x, y] of spots(way, attempt.groups, gap)) {
        // Of two mirror images, always the same one: the second tallest stands on the right of the tallest.
        if (attempt.groups.length === 1 && x === 0) continue;
        const better = withGroup(attempt, { ...way, x, y }, shape, next.length < most ? Infinity : next[most - 1].cost);
        if (!better || next.some(({ cost }) => Math.abs(cost - better.cost) < 1e-9)) continue; // the same place found twice
        next.push(better);
        next.sort((a, b) => a.cost - b.cost);
        if (next.length > most) next.pop();
      }
    };
    attempts.forEach((attempt) => ways.forEach((way) => consider(attempt, way)));
    attempts = next;
  }
  return attempts[0];
};
