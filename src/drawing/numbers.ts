// The numbers of the products on a flat drawing: each group of pieces has its own once, on a piece one can see.
import { type Block, coverOf, type Eye, findBadge } from './badges.ts';
import type { Shape } from './boxDrawing.ts';
import type { Cuboid, Project } from './iso.ts';

interface Numbered extends Cuboid {
  product: number;
}

export interface Drawn {
  project: Project;
  /** Pixels per unit along the edges of a box. */
  scale: number;
  width: number;
  height: number;
}

const HALF = Math.SQRT1_2;
const THIRD = 1 / Math.sqrt(3);
const SIXTH = 1 / Math.sqrt(6);
/** An edge of a box is seen at an angle: it looks shorter than it is. */
const SHORTER = Math.sqrt(2 / 3);

/** Where one looks from in a flat drawing: from above a corner, the three sides equally visible. */
const eyeOn = ({ project, scale, width, height }: Drawn): Eye => {
  const [left, top] = project(0, 0, 0);
  const whole = scale / SHORTER;
  return {
    right: [HALF, 0, -HALF], up: [-SIXTH, 2 * SIXTH, -SIXTH], toCamera: [THIRD, THIRD, THIRD],
    scale: whole, x: (width / 2 - left) / whole, y: (top - height / 2) / whole, width, height,
  };
};

const blockOf = ({ x, y, z, length, width, height }: Cuboid): Block => ({ from: [x, z, y], to: [x + length, z + height, y + width] });

/** `groups`: all the pieces of the drawing, those that belong together in one list. */
export const numbersOn = (groups: readonly (readonly Numbered[])[], drawn: Drawn): Shape[] => {
  const eye = eyeOn(drawn);
  const blocks = groups.map((group) => group.map(blockOf));
  const isHidden = coverOf(blocks, eye);
  return groups.flatMap(([first], i): Shape[] => {
    const badge = first && findBadge(blocks[i], isHidden, eye);
    if (!badge) return [];
    const [across, upwards, towards] = badge.center;
    const [x, y] = drawn.project(across, towards, upwards);
    return [{ kind: 'number', x, y, r: badge.radius, text: String(first.product + 1) }];
  });
};
