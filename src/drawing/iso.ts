// Flat drawings of boxes seen from a corner (isometric view). Pure geometry:
// numbers in, points out. x runs along the length towards the right of the
// drawing, y along the width towards the left, z upwards; (0, 0, 0) is the
// back corner of the box floor.
import type { Size } from '../domain/types.ts';

export interface Cuboid extends Size {
  x: number;
  y: number;
  z: number;
}

type Corner = readonly [number, number, number];
export type Project = (x: number, y: number, z: number) => readonly [number, number];

const COS30 = Math.sqrt(3) / 2;
/** Reach of an open flap, outwards and upwards: half of the shorter side long, it leans by 35 degrees. */
export const flapOf = ({ length, width }: Size): { out: number; up: number } => {
  const flap = Math.min(length, width) / 2;
  return { out: flap * 0.574, up: flap * 0.819 };
};

export const isometric = (scale: number, originX: number, originY: number): Project => (x, y, z) => [
  originX + (x - y) * COS30 * scale,
  originY + ((x + y) / 2 - z) * scale,
];

/** Corners as an SVG "points" text. */
export const points = (project: Project, corners: readonly Corner[]): string =>
  corners.map((corner) => project(...corner).map((v) => v.toFixed(1)).join(',')).join(' ');

/** The three faces one sees, the outline and the footprint of a piece. */
export const faces = (project: Project, piece: Cuboid, lift = 0) => {
  const { x, y } = piece;
  const z = piece.z + lift;
  const X = x + piece.length;
  const Y = y + piece.width;
  const Z = z + piece.height;
  return {
    top: points(project, [[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]),
    left: points(project, [[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]]),
    right: points(project, [[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]]),
    outline: points(project, [[x, Y, z], [X, Y, z], [X, y, z], [X, y, Z], [x, y, Z], [x, Y, Z]]),
    footprint: points(project, [[x, y, piece.z], [X, y, piece.z], [X, Y, piece.z], [x, Y, piece.z]]),
  };
};

/** An open box, flaps up: the inside behind the products, then the edges in front of them. */
export const openBox = (project: Project, size: Size) => {
  const { length: L, width: W, height: H } = size;
  const { out, up } = flapOf(size);
  return {
    floor: points(project, [[0, 0, 0], [L, 0, 0], [L, W, 0], [0, W, 0]]),
    wallLeft: points(project, [[0, 0, 0], [0, W, 0], [0, W, H], [0, 0, H]]),
    wallRight: points(project, [[0, 0, 0], [L, 0, 0], [L, 0, H], [0, 0, H]]),
    flapLeft: points(project, [[0, 0, H], [0, W, H], [-out, W, H + up], [-out, 0, H + up]]),
    flapRight: points(project, [[0, 0, H], [L, 0, H], [L, -out, H + up], [0, -out, H + up]]),
    base: points(project, [[0, W, 0], [L, W, 0], [L, 0, 0]]),
    rim: points(project, [[0, W, H], [L, W, H], [L, 0, H]]),
    postLeft: points(project, [[0, W, 0], [0, W, H]]),
    postFront: points(project, [[L, W, 0], [L, W, H]]),
    postRight: points(project, [[L, 0, 0], [L, 0, H]]),
  };
};

/** Room taken by an open box drawn at scale 1: half-widths each side of the back corner, above and below it. */
export const extent = (size: Size) => {
  const { length: L, width: W, height: H } = size;
  const { out, up } = flapOf(size);
  return { left: (W + out) * COS30, right: (L + out) * COS30, top: H + up + out / 2, bottom: (L + W) / 2 };
};

/** Places an open box in a frame, as large as it can be, standing on the bottom of the frame. */
export const fitBox = (size: Size, width: number, height: number, padding = 4, maxScale = Infinity) => {
  const e = extent(size);
  const scale = Math.min(maxScale, (width - 2 * padding) / (e.left + e.right), (height - 2 * padding) / (e.top + e.bottom));
  const left = (width - (e.left + e.right) * scale) / 2 + e.left * scale;
  return { scale, project: isometric(scale, left, height - padding - e.bottom * scale) };
};

const isBehind = (a: Cuboid, b: Cuboid): boolean =>
  a.x + a.length <= b.x || a.y + a.width <= b.y || a.z + a.height <= b.z;

/** The rectangle a piece takes on the screen, at scale 1. */
const screenOf = ({ x, y, z, length, width, height }: Cuboid) => ({
  left: x - y - width,
  right: x + length - y,
  top: (x + y) / 2 - z - height,
  bottom: (x + length + y + width) / 2 - z,
});

/**
 * Pairs of pieces that may hide each other: those that meet on the screen. The
 * screen is cut into squares, and each piece is only compared with those of its
 * own squares: thousands of small pieces stay quick to sort.
 */
const meetingPairs = (pieces: readonly Cuboid[], visit: (a: number, b: number) => void): void => {
  const screens = pieces.map(screenOf);
  const square = (screens.reduce((sum, { left, right, top, bottom }) => sum + right - left + bottom - top, 0) / 2 / pieces.length) || 1;
  const at = (value: number) => Math.floor(value / square);
  const squares = new Map<string, number[]>();
  screens.forEach(({ left, right, top, bottom }, piece) => {
    for (let column = at(left); column <= at(right); column++) {
      for (let row = at(top); row <= at(bottom); row++) {
        const key = `${column},${row}`;
        const others = squares.get(key);
        if (!others) {
          squares.set(key, [piece]);
          continue;
        }
        for (const other of others) {
          const o = screens[other];
          // Two pieces may share several squares: they are compared in the first one only.
          if (column !== at(Math.max(left, o.left)) || row !== at(Math.max(top, o.top))) continue;
          if (left < o.right && o.left < right && top < o.bottom && o.top < bottom) visit(other, piece);
        }
        others.push(piece);
      }
    }
  });
};

/** Pieces in painting order: whatever hides something comes after it. */
export const backToFront = <T extends Cuboid>(pieces: readonly T[]): T[] => {
  const waiting = pieces.map(() => 0); // how many pieces must be painted before this one
  const before: number[][] = pieces.map(() => []);
  meetingPairs(pieces, (a, b) => {
    const ab = isBehind(pieces[a], pieces[b]);
    if (ab === isBehind(pieces[b], pieces[a])) return; // overlapping by mistake
    const [first, second] = ab ? [a, b] : [b, a];
    before[first].push(second);
    waiting[second]++;
  });
  const order: T[] = [];
  const done = pieces.map(() => false);
  const ready = pieces.flatMap((_, i) => (waiting[i] === 0 ? [i] : [])).reverse();
  let stuck = 0;
  while (order.length < pieces.length) {
    let next = ready.pop();
    if (next === undefined) { // a ring of pieces: start anywhere
      while (done[stuck]) stuck++;
      next = stuck;
    }
    if (done[next]) continue;
    done[next] = true;
    order.push(pieces[next]);
    for (const other of before[next]) if (--waiting[other] === 0) ready.push(other);
  }
  return order;
};

/**
 * Drops the pieces nobody can see: those whose top, front and right side are
 * each entirely covered by one neighbour. Keeps big orders light to draw.
 */
export const visibleOnly = <T extends Cuboid>(pieces: readonly T[]): T[] => {
  if (pieces.length < 60) return [...pieces];
  const covers = (side: 'x' | 'y' | 'z', a: T, b: T): boolean => {
    const [p, q, r, s] = side === 'x'
      ? ['y', 'width', 'z', 'height'] as const
      : side === 'y' ? ['x', 'length', 'z', 'height'] as const : ['x', 'length', 'y', 'width'] as const;
    const depth = side === 'x' ? 'length' : side === 'y' ? 'width' : 'height';
    return b[side] === a[side] + a[depth] && b[p] <= a[p] && b[p] + b[q] >= a[p] + a[q] &&
      b[r] <= a[r] && b[r] + b[s] >= a[r] + a[s];
  };
  const touching = { x: new Map<number, T[]>(), y: new Map<number, T[]>(), z: new Map<number, T[]>() };
  for (const piece of pieces) {
    for (const side of ['x', 'y', 'z'] as const) {
      const list = touching[side].get(piece[side]);
      if (list) list.push(piece);
      else touching[side].set(piece[side], [piece]);
    }
  }
  const hidden = (a: T): boolean =>
    (['x', 'y', 'z'] as const).every((side) => {
      const end = a[side] + a[side === 'x' ? 'length' : side === 'y' ? 'width' : 'height'];
      return touching[side].get(end)?.some((b) => covers(side, a, b)) ?? false;
    });
  return pieces.filter((piece) => !hidden(piece));
};
