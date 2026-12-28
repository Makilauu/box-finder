import type { BoxSize, OrderLine, VerticalSide } from './types.ts';

/** One allowed way of putting a product down. `id` is unique across the whole order. */
export interface Pose {
  readonly id: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly vertical: VerticalSide;
  /** Same product, same side up. Pieces that share it are packed in one go, even with a quarter turn between them. */
  readonly manner: number;
  /** Turned on its side while the normal position also fits: it must not topple. */
  readonly mustStandFirm: boolean;
  /** What a step costs with the pieces this way, in half steps: 2 as measured, 3 turned over, 4 turned to stand on the smallest face. */
  readonly effort: 2 | 3 | 4;
}

export interface Item {
  readonly index: number;
  readonly poses: readonly Pose[];
  /** Share of the usable box volume taken by one piece. */
  readonly volume: number;
  readonly quantity: number;
}

/**
 * A tenth of a millimetre. A size written in inches and the same one in
 * centimetres differ by less than this: an exact fit must survive it.
 */
export const TOLERANCE = 1_000;

/** The order seen from one box: usable size (margin removed) and allowed poses. */
export interface Model {
  readonly X: number;
  readonly Y: number;
  readonly Z: number;
  readonly items: readonly Item[];
  readonly reach: readonly [Reach, Reach, Reach];
}

/** nx * ny * nz identical pieces, same pose, side by side. The engine only handles blocks. */
export interface Block {
  item: number;
  pose: number;
  manner: number;
  x1: number; y1: number; z1: number;
  x2: number; y2: number; z2: number;
  dx: number; dy: number; dz: number;
  nx: number; ny: number; nz: number;
}

export const blockCount = (b: Block): number => b.nx * b.ny * b.nz;

const posesOf = (line: OrderLine, X: number, Y: number, Z: number, firstId: number): Pose[] => {
  const { length: l, width: w, height: h } = line;
  const bySide: { [side in VerticalSide]: [number, number, number] } = {
    height: [l, w, h],
    width: [l, h, w],
    length: [w, h, l],
  };
  const poses: Pose[] = [];
  const fits = (dx: number, dy: number, dz: number) => dx <= X && dy <= Y && dz <= Z;
  const normalFits = line.vertical.includes('height') && (fits(l, w, h) || fits(w, l, h));
  for (const [side, vertical] of (['height', 'width', 'length'] as const).entries()) {
    if (!line.vertical.includes(vertical)) continue;
    const [a, b, dz] = bySide[vertical];
    for (const [dx, dy] of [[a, b], [b, a]]) {
      if (!fits(dx, dy, dz) || poses.some((p) => p.dx === dx && p.dy === dy && p.dz === dz)) continue;
      poses.push({
        id: firstId + poses.length, dx, dy, dz, vertical, manner: firstId / 2 + side, mustStandFirm: normalFits && dz !== h,
        effort: vertical === 'height' ? 2 : dz > dx && dz > dy ? 4 : 3,
      });
    }
  }
  return poses;
};

/**
 * Every total length obtained by lining pieces up along one axis, sorted.
 * null when there are too many of them (tiny pieces): any length is then
 * considered reachable, which only makes the scores a little less sharp.
 */
export type Reach = Float64Array | null;
const MAX_REACH = 6000;

const reachable = (sizes: number[], max: number): Reach => {
  const sums = [0];
  const seen = new Set<number>(sums);
  for (const size of Array.from(new Set(sizes)).sort((a, b) => b - a)) {
    for (let i = 0; i < sums.length; i++) {
      const sum = sums[i] + size;
      if (sum > max || seen.has(sum)) continue;
      if (sums.length >= MAX_REACH) return null;
      seen.add(sum);
      sums.push(sum);
    }
  }
  return Float64Array.from(sums.sort((a, b) => a - b));
};

/** Longest reachable length that fits in `room`: what is above it is lost whatever we do. */
export const usableLength = (reach: Reach, room: number): number => {
  if (reach === null) return room;
  let low = 0;
  let high = reach.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (reach[middle] <= room) low = middle;
    else high = middle - 1;
  }
  return reach[low];
};

const withoutMargin = ({ length, width, height }: BoxSize, margin: number): [number, number, number] =>
  [length - 2 * margin, width - 2 * margin, height - 2 * margin];

/** Can one piece enter the box, in at least one allowed position? */
export const canEnter = (line: OrderLine, box: BoxSize, margin: number): boolean => {
  const [X, Y, Z] = withoutMargin(box, margin);
  return posesOf(line, X + TOLERANCE, Y + TOLERANCE, Z + TOLERANCE, 0).length > 0;
};

/** One side of the box and the lengths it can hold. The tolerance is used only where it lets a row of pieces go in. */
const sideOf = (room: number, sizes: number[]): { room: number; reach: Reach } => {
  const reach = reachable(sizes, room + TOLERANCE);
  const longest = reach ? reach[reach.length - 1] : Math.max(...sizes.map((size) => Math.floor((room + TOLERANCE) / size) * size));
  return { room: Math.max(room, longest), reach };
};

/** The same order with each product kept the way it was measured, wherever it goes in like that. */
export const keepUpright = (model: Model): Model => ({
  ...model,
  items: model.items.map((item) => {
    const poses = item.poses.filter(({ vertical }) => vertical === 'height');
    return poses.length > 0 ? { ...item, poses } : item;
  }),
});

/** null when at least one product cannot enter the box in any allowed position. */
export const buildModel = (order: OrderLine[], box: BoxSize, margin: number): Model | null => {
  const rooms = withoutMargin(box, margin);
  if (Math.min(...rooms) <= 0 || order.length === 0) return null;
  const [roomX, roomY, roomZ] = rooms;
  const poses = order.map((line, index) => posesOf(line, roomX + TOLERANCE, roomY + TOLERANCE, roomZ + TOLERANCE, index * 6));
  if (poses.some((list) => list.length === 0)) return null;
  const all = poses.flat();
  const x = sideOf(roomX, all.map((p) => p.dx));
  const y = sideOf(roomY, all.map((p) => p.dy));
  const z = sideOf(roomZ, all.map((p) => p.dz));
  return {
    X: x.room,
    Y: y.room,
    Z: z.room,
    items: order.map((line, index) => ({
      index,
      poses: poses[index],
      volume: (line.length / x.room) * (line.width / y.room) * (line.height / z.room),
      quantity: line.quantity,
    })),
    reach: [x.reach, y.reach, z.reach],
  };
};
