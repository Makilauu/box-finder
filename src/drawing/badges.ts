// Which item carries the number of its product, on which face, and how large. The same for the flat drawings and for
// the 3D scene. Pure geometry: x goes to the right along the box, y upwards, z towards its front.
import { clamp, dot, type Triple } from './maths.ts';

/** The room something takes: its lowest corner, at the back on the left, and the opposite one. */
export interface Block {
  from: Triple;
  to: Triple;
}

/** From where one looks, and what is in the picture. */
export interface Eye {
  /** Right and up on the screen, and the direction of the viewer. */
  right: Triple;
  up: Triple;
  toCamera: Triple;
  /** Pixels per unit. */
  scale: number;
  /** The point in the middle of the picture, along right and up. */
  x: number;
  y: number;
  /** Of the picture, in pixels. */
  width: number;
  height: number;
}

export interface Badge {
  /** Position of the item in the list. */
  item: number;
  center: Triple;
  /** Direction of the face it lies on. */
  normal: Triple;
  /** In pixels. */
  radius: number;
}

/** In pixels, as in the flat drawings. Smaller, a number cannot be read. */
export const SMALLEST = 8;
export const LARGEST = 16;
/** Share of the room taken in a face, so that its pattern still shows around the badge. */
const SHARE = 0.8;

type Axis = 0 | 1 | 2;
const AXES = [0, 1, 2] as const;
const SIDES_OF = [[1, 2], [0, 2], [0, 1]] as const;

/** Is every face of this item too small, however it is looked at? All the items of a step have the same three sizes. */
const isTiny = ({ from, to }: Block, scale: number): boolean => {
  const [length, height, width] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  // The largest face is as narrow as the second of the three sizes.
  const narrow = Math.max(Math.min(length, height), Math.min(length, width), Math.min(height, width));
  return (narrow * scale) / 2 < SMALLEST;
};

/** The badge of one face of an item, if the face is large enough on the screen and in the picture. */
const badgeOn = (items: readonly Block[], item: number, axis: Axis, eye: Eye): Badge | null => {
  const { from, to } = items[item];
  const { right, up, toCamera, scale } = eye;
  if (Math.abs(toCamera[axis]) < 0.02) return null; // seen edge-on
  // Seen at an angle, a face is a parallelogram: what counts is the distance between its opposite sides.
  const distance = (side: Axis, other: Axis): number =>
    ((to[side] - from[side]) * scale * Math.abs(toCamera[axis])) / Math.sqrt(1 - toCamera[other] ** 2);
  const [a, b] = SIDES_OF[axis];
  const room = Math.min(distance(a, b), distance(b, a)) / 2;
  if (room < SMALLEST) return null;

  const radius = clamp(room * SHARE, SMALLEST, LARGEST);
  const outwards = Math.sign(toCamera[axis]);
  const at = (i: Axis): number => (i !== axis ? (from[i] + to[i]) / 2 : outwards > 0 ? to[i] : from[i]);
  const center: Triple = [at(0), at(1), at(2)];
  if (Math.abs(dot(center, right) - eye.x) * scale > eye.width / 2 - radius) return null;
  if (Math.abs(dot(center, up) - eye.y) * scale > eye.height / 2 - radius) return null;
  return { item, center, normal: [axis === 0 ? outwards : 0, axis === 1 ? outwards : 0, axis === 2 ? outwards : 0], radius };
};

/** Four points of the rim of a badge, on the face it lies on. */
const rimOf = ({ center, normal, radius }: Badge, { right, up, toCamera, scale }: Eye): Triple[] => {
  const reach = radius / scale;
  return [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].map(([x, y]) => {
    const depth = -(x * dot(right, normal) + y * dot(up, normal)) / dot(toCamera, normal);
    const at = (i: Axis): number => center[i] + x * right[i] + y * up[i] + depth * toCamera[i];
    return [at(0), at(1), at(2)];
  });
};

/** Does this block stand between a point and the camera? */
const hides = ({ from, to }: Block, point: Triple, toCamera: Triple): boolean => {
  // The way from the point to the camera, inside the block: from `enter` to `leave`.
  let enter = 0;
  let leave = Infinity;
  for (const axis of AXES) {
    const step = toCamera[axis];
    if (Math.abs(step) < 1e-6) {
      if (point[axis] <= from[axis] || point[axis] >= to[axis]) return false;
    } else {
      const one = (from[axis] - point[axis]) / step;
      const two = (to[axis] - point[axis]) / step;
      enter = Math.max(enter, Math.min(one, two));
      leave = Math.min(leave, Math.max(one, two));
      if (leave - enter < 1e-3) return false; // beside it, or just touching it
    }
  }
  return true;
};

/** In pixels. */
const CELL = 20;

/**
 * Says whether something hides a point from the camera. There can be thousands of blocks in the steps: they are sorted
 * by their place on the screen, and a point is only compared with those drawn around it, the nearest first. The
 * sorting waits for the first question: when every item is too small for a number, there is none.
 */
export const coverOf = (steps: readonly (readonly Block[])[], eye: Eye): ((point: Triple) => boolean) => {
  const { right, up, toCamera, scale, width, height } = eye;
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const columnOf = (across: number): number => clamp(Math.floor(((across - eye.x) * scale + width / 2) / CELL), 0, columns - 1);
  const rowOf = (upwards: number): number => clamp(Math.floor(((upwards - eye.y) * scale + height / 2) / CELL), 0, rows - 1);

  const sort = (): Block[][] => {
    const cells: Block[][] = Array.from({ length: columns * rows }, () => []);
    // The middle of a block and half its size, along an axis of the screen.
    const middle = ({ from, to }: Block, axis: Triple): number => (dot(from, axis) + dot(to, axis)) / 2;
    const half = ({ from, to }: Block, axis: Triple): number =>
      AXES.reduce<number>((sum, i) => sum + (to[i] - from[i]) * Math.abs(axis[i]), 0) / 2;
    const nearestFirst = steps
      .flatMap((step) => step.map((block) => ({ block, near: middle(block, toCamera) })))
      .sort((a, b) => b.near - a.near);
    for (const { block } of nearestFirst) {
      const [x, y] = [middle(block, right), middle(block, up)];
      const [w, h] = [half(block, right), half(block, up)];
      if ((Math.abs(x - eye.x) - w) * scale > width / 2 || (Math.abs(y - eye.y) - h) * scale > height / 2) continue; // out of the picture
      const last = columnOf(x + w);
      const top = rowOf(y + h);
      for (let row = rowOf(y - h); row <= top; row++) {
        for (let column = columnOf(x - w); column <= last; column++) cells[row * columns + column].push(block);
      }
    }
    return cells;
  };
  let cells: Block[][] | null = null;
  return (point) => {
    cells ??= sort();
    const around = cells[rowOf(dot(point, up)) * columns + columnOf(dot(point, right))];
    return around.some((block) => hides(block, point, toCamera));
  };
};

/**
 * The number of a product goes on one of the items that were packed together: on the top of the nearest one where it
 * can be read, or else on a side. `keep`: the item that had it a moment ago keeps it for as long as it can, so that
 * numbers do not jump around while the box turns.
 */
export const findBadge = (items: readonly Block[], isHidden: (point: Triple) => boolean, eye: Eye, keep?: number): Badge | null => {
  const { toCamera, scale } = eye;
  if (isTiny(items[0], scale)) return null;
  const canBeRead = (badge: Badge | null): badge is Badge =>
    badge !== null && !isHidden(badge.center) && !rimOf(badge, eye).some(isHidden);
  // The top first, then the side one sees best.
  const faces: readonly Axis[] = Math.abs(toCamera[2]) >= Math.abs(toCamera[0]) ? [1, 2, 0] : [1, 0, 2];

  if (keep !== undefined) {
    const kept = faces.map((axis) => badgeOn(items, keep, axis, eye)).find(canBeRead);
    if (kept) return kept;
  }
  for (const axis of faces) {
    const found = items
      .map((_, item) => badgeOn(items, item, axis, eye))
      .filter((badge) => badge !== null)
      .sort((a, b) => dot(b.center, toCamera) - dot(a.center, toCamera))
      .find(canBeRead);
    if (found) return found;
  }
  return null;
};
