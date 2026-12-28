import { type Block, type Model, usableLength } from './model.ts';
import { stepKey } from './steps.ts';

// Fills ONE box, block after block. The empty part of the box is described by
// "maximal spaces": the largest empty cuboids, which may overlap each other.
// Each turn picks a space, tries every block that fits in its corner and keeps
// the best score. A block above the floor must rest on what is already there.

interface Space {
  x1: number; y1: number; z1: number;
  x2: number; y2: number; z2: number;
  /** Nothing can be put down here for now, for lack of support. */
  closed: boolean;
}

export interface FillSettings {
  /** Which space comes first: 0 lowest, 1 closest to the back, 2 leftmost, 3 closest to the corner. */
  order: number;
  /** Weight of the faces touching a wall or a neighbour: 0, 1 or 4. */
  contact: number;
  /** Weight of what stays usable around the block: 1 or 4. */
  usable: number;
  /** Prefer big pieces over rows of small ones, from 0 (no) to 3 (almost always). */
  bigFirst: number;
  /** Dislike blocks that add packing steps: 0, 1 (a little) or 2 (a lot). */
  fewSteps: number;
  /** Also try blocks that are a single layer high. */
  singleLayers: boolean;
  /** 0 = always the best score; above, scores are shaken to explore other ways. */
  noise: number;
}

/** What is allowed for the sake of a safe, easy packing. */
export interface Rules {
  /** Share of its base every piece must rest on, 0.5 to 1. */
  minSupport: number;
  /** May a piece turned on its edge stand alone, however tall and thin it is? */
  slender: boolean;
  /** May a piece rest on pieces much smaller than itself? */
  bigOnSmall: boolean;
}

/** Counts the work done, so that a search stops after the same effort on every machine. */
export interface Work {
  left: number;
}

const MAX_BLOCKS = 2000;
/** "Much smaller" = at least this many times less volume. */
const MUCH_SMALLER = 5;
/** Above this many layers in one block, the others are taken as new steps without looking. */
const MAX_LEVELS = 40;

// Products and square roots only: every browser gives exactly the same result,
// which Math.pow with decimals does not promise.
const power = (x: number, exponent: number): number => (exponent === 4 ? x * x * x * x : x);

/** count to the power of 0, 1/4, 1/2 or 3/4. */
const quarters = (count: number, n: number): number => {
  const half = Math.sqrt(count);
  return n === 0 ? 1 : n === 1 ? Math.sqrt(half) : n === 2 ? half : half * Math.sqrt(half);
};

const rowCache = new Map<number, number[]>();
/** Row lengths worth trying: all of them when few, the ends and the middle when many. */
const rowSizes = (max: number, onSupport: number): number[] => {
  const key = max * 100_003 + onSupport;
  let sizes = rowCache.get(key);
  if (!sizes) {
    const wanted = max <= 8
      ? Array.from({ length: max }, (_, i) => max - i)
      : [max, max - 1, max - 2, max - 3, max >> 1, 4, 3, 2, 1, onSupport];
    sizes = Array.from(new Set(wanted)).filter((n) => n >= 1 && n <= max).sort((a, b) => b - a);
    if (rowCache.size > 5000) rowCache.clear();
    rowCache.set(key, sizes);
  }
  return sizes;
};

const nextSpace = (spaces: readonly Space[], order: number): Space | null => {
  let best: Space | null = null;
  let a = 0;
  let b = 0;
  let c = 0;
  for (const s of spaces) {
    if (s.closed) continue;
    const first = order === 0 ? s.z1 : order === 1 ? s.y1 : order === 2 ? s.x1 : s.x1 + s.y1 + s.z1;
    const second = order === 0 ? s.y1 : s.z1;
    const third = order === 1 ? s.x1 : order === 0 ? s.x1 : s.y1;
    if (best === null || first < a || (first === a && (second < b || (second === b && third < c)))) {
      best = s;
      a = first;
      b = second;
      c = third;
    }
  }
  return best;
};

/** Share of the block's faces touching a wall, the floor or another block. */
const touching = (
  model: Model, blocks: readonly Block[],
  x1: number, y1: number, z1: number, bx: number, by: number, bz: number
): number => {
  const x2 = x1 + bx;
  const y2 = y1 + by;
  const z2 = z1 + bz;
  let area = 0;
  if (x1 === 0) area += by * bz;
  if (x2 === model.X) area += by * bz;
  if (y1 === 0) area += bx * bz;
  if (y2 === model.Y) area += bx * bz;
  if (z1 === 0) area += bx * by;
  if (z2 === model.Z) area += bx * by;
  for (const b of blocks) {
    const ox = Math.min(x2, b.x2) - Math.max(x1, b.x1);
    const oy = Math.min(y2, b.y2) - Math.max(y1, b.y1);
    const oz = Math.min(z2, b.z2) - Math.max(z1, b.z1);
    if (ox === 0 && oy > 0 && oz > 0) area += oy * oz;
    else if (oy === 0 && ox > 0 && oz > 0) area += ox * oz;
    else if (oz === 0 && ox > 0 && oy > 0) area += ox * oy;
  }
  return area / (2 * (bx * by + bx * bz + by * bz));
};

/** Does every piece of the first layer rest on `minSupport` of its base at least? */
const isSupported = (
  below: readonly Block[], x: number, y: number,
  dx: number, dy: number, nx: number, ny: number, minSupport: number
): boolean => {
  const restingArea = (x1: number, y1: number, x2: number, y2: number): number => {
    let area = 0;
    for (const b of below) {
      const ox = Math.min(x2, b.x2) - Math.max(x1, b.x1);
      const oy = Math.min(y2, b.y2) - Math.max(y1, b.y1);
      if (ox > 0 && oy > 0) area += ox * oy;
    }
    return area;
  };
  const whole = nx * dx * ny * dy;
  const resting = restingArea(x, y, x + nx * dx, y + ny * dy);
  if (resting >= whole * (1 - 1e-9)) return true;
  if (minSupport >= 1 || resting < whole * minSupport) return false;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const px = x + i * dx;
      const py = y + j * dy;
      if (restingArea(px, py, px + dx, py + dy) < dx * dy * minSupport) return false;
    }
  }
  return true;
};

// A piece turned on its edge falls over when it is more than SLENDER times
// taller than thick, unless its row is thick enough or the gap around it is
// too narrow to fall into.
const SLENDER = 5;
const standsFirm = (thickness: number, room: number, height: number): boolean =>
  thickness * SLENDER >= height || (room - thickness) * SLENDER <= height;

const inside = (a: Space, b: Space): boolean =>
  a.x1 >= b.x1 && a.x2 <= b.x2 && a.y1 >= b.y1 && a.y2 <= b.y2 && a.z1 >= b.z1 && a.z2 <= b.z2;

/** Takes the block out of every space it cuts, and forgets the spaces that became useless. */
const cutSpaces = (spaces: readonly Space[], b: Block, model: Model, left: readonly number[]): Space[] => {
  const kept: Space[] = [];
  const cut: Space[] = [];
  for (const s of spaces) {
    const overX = b.x1 < s.x2 && b.x2 > s.x1;
    const overY = b.y1 < s.y2 && b.y2 > s.y1;
    if (!overX || !overY || b.z1 >= s.z2 || b.z2 <= s.z1) {
      // The top of the block may be the support this space was waiting for.
      if (s.closed && s.z1 === b.z2 && overX && overY) s.closed = false;
      kept.push(s);
      continue;
    }
    if (b.x1 > s.x1) cut.push({ ...s, x2: b.x1 });
    if (b.x2 < s.x2) cut.push({ ...s, x1: b.x2 });
    if (b.y1 > s.y1) cut.push({ ...s, y2: b.y1 });
    if (b.y2 < s.y2) cut.push({ ...s, y1: b.y2 });
    if (b.z1 > s.z1) cut.push({ ...s, z2: b.z1 });
    if (b.z2 < s.z2) cut.push({ ...s, z1: b.z2, closed: false });
  }
  const stillUseful = (s: Space): boolean =>
    model.items.some((item) => left[item.index] > 0 && item.poses.some(
      (p) => p.dx <= s.x2 - s.x1 && p.dy <= s.y2 - s.y1 && p.dz <= s.z2 - s.z1
    ));
  const fresh = cut.filter(stillUseful);
  const largest = fresh.filter((s, i) =>
    !kept.some((k) => inside(s, k)) &&
    !fresh.some((other, j) => j !== i && inside(s, other) && (j < i || !inside(other, s))));
  return kept.concat(largest);
};

/**
 * One attempt at filling a box with what is left of the order.
 * `values[i]` is what a piece of product i is worth: its volume, or more when
 * the product is hard to place and must not be left for the last boxes.
 */
export const fillBox = (
  model: Model, remaining: readonly number[], values: readonly number[],
  settings: FillSettings, rules: Rules, random: () => number, work: Work
): Block[] => {
  const { contact, usable, bigFirst, fewSteps, singleLayers, noise, order } = settings;
  const [reachX, reachY, reachZ] = model.reach;
  const left = remaining.slice();
  let toPlace = left.reduce((sum, n) => sum + n, 0);
  const blocks: Block[] = [];
  const steps = new Set<number>();
  let spaces: Space[] = [{ x1: 0, y1: 0, z1: 0, x2: model.X, y2: model.Y, z2: model.Z, closed: false }];

  while (toPlace > 0 && blocks.length < MAX_BLOCKS) {
    const space = nextSpace(spaces, order);
    if (space === null) break;
    const { x1: sx, y1: sy, z1: z, x2: sx2, y2: sy2 } = space;
    const below = z === 0 ? null : blocks.filter(
      (b) => b.z2 === z && b.x1 < sx2 && b.x2 > sx && b.y1 < sy2 && b.y2 > sy
    );
    // Only the blocks along the edge of the space can touch what goes in it.
    const around = contact === 0 ? blocks : blocks.filter(
      (b) => b.x2 >= sx && b.x1 <= sx2 && b.y2 >= sy && b.y1 <= sy2 && b.z2 >= z && b.z1 <= space.z2
    );
    // Where to start: the corner of the space, or the corner of a piece that carries it.
    const corners = [{ x: sx, y: sy, x2: sx2, y2: sy2 }];
    if (below !== null) {
      for (const b of below) {
        const x = Math.max(sx, b.x1);
        const y = Math.max(sy, b.y1);
        const known = corners.find((c) => c.x === x && c.y === y);
        if (known) {
          known.x2 = Math.min(known.x2, b.x2);
          known.y2 = Math.min(known.y2, b.y2);
        } else corners.push({ x, y, x2: b.x2, y2: b.y2 });
      }
    }
    const roomZ = space.z2 - z;
    const spaceVolume = (sx2 - sx) * (sy2 - sy) * roomZ;
    let best: Block | null = null;
    let bestScore = 0;
    let fits = false;

    for (const corner of corners) {
      const roomX = sx2 - corner.x;
      const roomY = sy2 - corner.y;
      for (const item of model.items) {
        const available = left[item.index];
        if (available === 0) continue;
        const value = values[item.index];
        const carriers = below === null || rules.bigOnSmall ? below : below.filter(
          (b) => model.items[b.item].volume * MUCH_SMALLER > item.volume
        );
        for (const pose of item.poses) {
          const { dx, dy, dz } = pose;
          if (dx > roomX || dy > roomY || dz > roomZ) continue;
          fits = true;
          const maxZ = Math.floor(roomZ / dz);
          const watch = pose.mustStandFirm && !rules.slender;
          const mostX = Math.min(available, Math.floor(roomX / dx));
          const mostY = Math.min(available, Math.floor(roomY / dy));
          // Budget spent (very long orders): only the largest block of each pose.
          const rowsX = work.left > 0 ? rowSizes(mostX, Math.floor((corner.x2 - corner.x) / dx)) : [mostX];
          const rowsY = work.left > 0 ? rowSizes(mostY, Math.floor((corner.y2 - corner.y) / dy)) : [Math.min(mostY, Math.floor(available / mostX))];
          for (const nx of rowsX) {
            const bx = nx * dx;
            if (watch && !standsFirm(bx, roomX, dz)) continue;
            const lengthX = bx + usableLength(reachX, roomX - bx);
            for (const ny of rowsY) {
              const perLayer = nx * ny;
              if (perLayer > available) continue;
              const by = ny * dy;
              if (watch && !standsFirm(by, roomY, dz)) continue;
              const lengthXY = lengthX * (by + usableLength(reachY, roomY - by));
              for (let nz = Math.min(maxZ, Math.floor(available / perLayer)); ; nz = 1) {
                work.left--;
                const count = perLayer * nz;
                // Every factor below is at most 1: no need to go on once behind.
                let score = value * count;
                if (score > bestScore) {
                  const bz = nz * dz;
                  score *= power((lengthXY * (bz + usableLength(reachZ, roomZ - bz))) / spaceVolume, usable);
                  score /= quarters(count, bigFirst);
                  if (fewSteps > 0) {
                    let added = 1 + Math.max(0, nz - MAX_LEVELS);
                    for (let k = 0; k < nz && k < MAX_LEVELS; k++) if (!steps.has(stepKey(z + k * dz, pose.manner))) added++;
                    score /= fewSteps === 1 ? Math.sqrt(added) : added;
                  }
                  if (noise > 0) score *= 1 - noise * random();
                  if (contact > 0 && score > bestScore) {
                    work.left -= around.length >> 3;
                    score *= power(touching(model, around, corner.x, corner.y, z, bx, by, bz), contact);
                  }
                  if (score > bestScore && (carriers === null || isSupported(carriers, corner.x, corner.y, dx, dy, nx, ny, rules.minSupport))) {
                    bestScore = score;
                    best = {
                      item: item.index, pose: pose.id, manner: pose.manner, dx, dy, dz, nx, ny, nz,
                      x1: corner.x, y1: corner.y, z1: z,
                      x2: corner.x + bx, y2: corner.y + by, z2: z + bz,
                    };
                  }
                }
                if (nz === 1 || !singleLayers) break;
              }
            }
          }
        }
      }
    }

    if (best === null) {
      if (fits) space.closed = true;
      else spaces = spaces.filter((s) => s !== space);
      continue;
    }
    blocks.push(best);
    for (let k = 0; k < best.nz; k++) steps.add(stepKey(z + k * best.dz, best.manner));
    const count = best.nx * best.ny * best.nz;
    left[best.item] -= count;
    toPlace -= count;
    work.left -= spaces.length + blocks.length;
    if (toPlace > 0) spaces = cutSpaces(spaces, best, model, left);
  }
  return blocks;
};
