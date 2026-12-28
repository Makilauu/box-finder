// What a packer needs to know about a step, worked out from the positions
// alone. No words here: see stepTexts.ts.
import type { Size } from '../domain/types.ts';
import type { PackedBox, PlacedItem } from '../packing/types.ts';

/** flat: on its largest face; edge: on its side; upright: on its end. */
export type Posture = 'flat' | 'edge' | 'upright';

export interface Place {
  side: 'left' | 'middle' | 'right' | 'all';
  depth: 'back' | 'middle' | 'front' | 'all';
}

/** row: side by side; file: one behind the other; grid: full rows; spread: anything else, the drawing says it. */
export interface Arrangement {
  kind: 'single' | 'row' | 'file' | 'grid' | 'spread';
  rows: number;
  perRow: number;
}

export interface StepFacts {
  product: number;
  count: number;
  level: number;
  /** null when the three sides are equal: any way up will do. */
  posture: Posture | null;
  /** How high a piece stands, once laid that way. */
  height: number;
  arrangement: Arrangement;
  /** Separate groups of touching pieces, those in the same place added up. */
  groups: { count: number; place: Place }[];
  /** Pieces lengthwise and pieces across, when the step has both. */
  turned: { along: number; across: number } | null;
  /** The products it rests on. Empty on the floor of the box. */
  on: number[];
}

/** The sides of a product, and whether the seller asked to keep it upright. */
type Product = Size & { upright?: boolean };

export const postureOf = (product: Product, height: number): Posture | null => {
  // Whatever its shape: "flat" or "any way up" would tell the packer the opposite of what was asked.
  if (product.upright) return 'upright';
  const [small, medium, large] = [product.length, product.width, product.height].sort((a, b) => a - b);
  if (small === large) return null;
  if (height === small) return 'flat';
  return height === large && large !== medium ? 'upright' : 'edge';
};

/** The ways a product lies in a box, in the order it is packed. Known even when the pieces are not placed one by one. */
export const waysToLie = (products: readonly Product[], { steps }: Pick<PackedBox, 'steps'>, product: number): { posture: Posture | null; height: number }[] => {
  const heights = new Set(steps.filter((step) => step.product === product).map((step) => products[product][step.vertical]));
  return [...heights].map((height) => ({ posture: postureOf(products[product], height), height }));
};

/** How many pieces of a product are in a box. */
export const countIn = ({ steps }: Pick<PackedBox, 'steps'>, product: number): number =>
  steps.reduce((sum, step) => sum + (step.product === product ? step.count : 0), 0);

interface Zone {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const zoneOf = (item: PlacedItem): Zone => ({ x0: item.x, x1: item.x + item.length, y0: item.y, y1: item.y + item.width });
const around = (items: readonly PlacedItem[]): Zone =>
  items.map(zoneOf).reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }));
const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);

/** A zone "fills" a direction when it takes 85% of it, or 80% with nothing beside it. */
const share = (from: number, to: number, size: number, beside: boolean): 0 | 1 | 2 | 3 => {
  const span = (to - from) / size;
  if (span >= 0.85 || (span >= 0.8 && !beside)) return 3;
  const center = (from + to) / 2 / size;
  // What nearly touches one wall leaves room on the other side for the pieces of a later step: it is not in the middle.
  const [before, after] = [from, size - to];
  if (center < 0.4 || before < after / 3) return 0;
  return center > 0.6 || after < before / 3 ? 2 : 1;
};

/** `gap`: what is left free at each wall. Places are measured inside it. */
const placeOf = (box: Size, gap: number, zone: Zone, others: readonly Zone[]): Place => {
  const besideX = others.some((o) => overlap(o.y0, o.y1, zone.y0, zone.y1) > 0 && (o.x0 >= zone.x1 || o.x1 <= zone.x0));
  const besideY = others.some((o) => overlap(o.x0, o.x1, zone.x0, zone.x1) > 0 && (o.y0 >= zone.y1 || o.y1 <= zone.y0));
  return {
    side: (['left', 'middle', 'right', 'all'] as const)[share(zone.x0 - gap, zone.x1 - gap, box.length - 2 * gap, besideX)],
    depth: (['back', 'middle', 'front', 'all'] as const)[share(zone.y0 - gap, zone.y1 - gap, box.width - 2 * gap, besideY)],
  };
};

const touch = (a: Zone, b: Zone): boolean => {
  const x = overlap(a.x0, a.x1, b.x0, b.x1);
  const y = overlap(a.y0, a.y1, b.y0, b.y1);
  return (x === 0 && y > 0) || (y === 0 && x > 0);
};

/** Groups of pieces that touch each other. */
const cluster = (items: readonly PlacedItem[]): PlacedItem[][] => {
  const left = [...items];
  const groups: PlacedItem[][] = [];
  for (let first = left.shift(); first; first = left.shift()) {
    const group = [first];
    for (const member of group) { // grows while it is being read
      for (let i = left.length - 1; i >= 0; i--) {
        if (touch(zoneOf(member), zoneOf(left[i]))) group.push(...left.splice(i, 1));
      }
    }
    groups.push(group);
  }
  return groups;
};

const arrange = (items: readonly PlacedItem[]): Arrangement => {
  if (items.length === 1) return { kind: 'single', rows: 1, perRow: 1 };
  const { x0, x1, y0, y1 } = around(items);
  const { length, width } = items[0];
  const perRow = (x1 - x0) / length;
  const rows = (y1 - y0) / width;
  const regular = items.every((item) => item.length === length && (item.x - x0) % length === 0 && (item.y - y0) % width === 0);
  if (!regular || perRow * rows !== items.length) return { kind: 'spread', rows: 0, perRow: 0 };
  return { kind: rows === 1 ? 'row' : perRow === 1 ? 'file' : 'grid', rows, perRow };
};

/** Beyond this many pieces, a step is described without looking at each neighbour. */
const MANY = 600;

/** `size` is the box, `products` the products as measured. null when the pieces of the step were not worked out one by one. */
export const describeStep = (size: Size, products: readonly Product[], { items, steps }: Pick<PackedBox, 'items' | 'steps'>, index: number): StepFacts | null => {
  const step = steps[index];
  const mine = step.items.map((i) => items[i]);
  const [one] = mine;
  if (!one) return null;
  const own = new Set(step.items);
  // The lowest pieces stand on the gap, the same as at the walls.
  const gap = Math.min(...items.map((item) => item.z));
  const beside = items.filter((o, i) => !own.has(i) && overlap(o.z, o.z + o.height, one.z, one.z + one.height) > 0).map(zoneOf);
  const groups: StepFacts['groups'] = [];
  const clusters = mine.length > MANY ? [mine] : cluster(mine);
  const zones = clusters.map(around);
  for (const [i, group] of clusters.entries()) {
    // The other groups of the step take room too: next to one of them, a group does not go "from wall to wall".
    const place = placeOf(size, gap, zones[i], [...beside, ...zones.filter((_, j) => j !== i)]);
    const known = groups.find((other) => other.place.side === place.side && other.place.depth === place.depth);
    if (known) known.count += group.length;
    else groups.push({ count: group.length, place });
  }
  const along = mine.filter((item) => item.length >= item.width).length;
  const under = one.z === gap ? [] : items.filter((o) => o.z + o.height === one.z && mine.some((item) =>
    overlap(o.x, o.x + o.length, item.x, item.x + item.length) > 0 && overlap(o.y, o.y + o.width, item.y, item.y + item.width) > 0));
  return {
    product: step.product,
    count: step.count,
    level: step.level,
    posture: postureOf(products[step.product], one.height),
    height: one.height,
    arrangement: groups.length > 1 ? { kind: 'spread', rows: 0, perRow: 0 } : arrange(mine),
    groups,
    turned: along > 0 && along < mine.length ? { along, across: mine.length - along } : null,
    on: [...new Set(under.map((item) => item.product))],
  };
};
