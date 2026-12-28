// The open cardboard box as plain shapes: its sides, its flaps, its edges, and the words on the ground that name its
// front and its back.
import { flapOf } from '../drawing/iso.ts';
import { INSIDE } from '../drawing/patterns.ts';
import { mix, smooth, type Triple } from '../drawing/maths.ts';
import type { SceneBox } from './content.ts';

/** Where the cardboard is. `around`: how far it stands from the inside of the box. */
const wallsOf = ({ length, width, height }: SceneBox, around: number) =>
  ({ left: -around, right: length + around, bottom: -around, top: height, back: -around, front: width + around });

export interface Panel {
  /** One after the other around it. */
  corners: readonly [Triple, Triple, Triple, Triple];
  color: string;
}

/** The inside of the box. Each panel turns its back to the outside: from there it is not drawn. */
export const panelsOf = (box: SceneBox, around: number): Panel[] => {
  const { left, right, bottom, top, back, front } = wallsOf(box, around);
  return [
    { corners: [[left, bottom, front], [left, bottom, back], [left, top, back], [left, top, front]], color: INSIDE.wallLeft },
    { corners: [[right, bottom, back], [right, bottom, front], [right, top, front], [right, top, back]], color: INSIDE.wallLeft },
    { corners: [[left, bottom, back], [right, bottom, back], [right, top, back], [left, top, back]], color: INSIDE.wallRight },
    { corners: [[right, bottom, front], [left, bottom, front], [left, top, front], [right, top, front]], color: INSIDE.wallRight },
    { corners: [[left, bottom, back], [left, bottom, front], [right, bottom, front], [right, bottom, back]], color: INSIDE.floor },
  ];
};

/** The way a wall looks outside, seen from above: along the length, then towards the front. */
type Direction = readonly [number, number];

export interface BoxEdge {
  from: Triple;
  to: Triple;
  /** The two walls it belongs to; twice the same for an edge that lies on one. */
  walls: readonly [Direction, Direction];
  part: 'post' | 'base' | 'rim';
}

export const edgesOf = (box: SceneBox, around: number): BoxEdge[] => {
  const { left, right, bottom, top, back, front } = wallsOf(box, around);
  const [toLeft, toRight, toBack, toFront]: Direction[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const corners: { x: number; z: number; walls: readonly [Direction, Direction]; next: Direction }[] = [
    { x: left, z: back, walls: [toLeft, toBack], next: toBack },
    { x: right, z: back, walls: [toRight, toBack], next: toRight },
    { x: right, z: front, walls: [toRight, toFront], next: toFront },
    { x: left, z: front, walls: [toLeft, toFront], next: toLeft },
  ];
  // From each corner: up, then along the wall to the next corner, below and above.
  return corners.flatMap(({ x, z, walls, next }, i): BoxEdge[] => {
    const other = corners[(i + 1) % corners.length];
    return [
      { from: [x, bottom, z], to: [x, top, z], walls, part: 'post' },
      { from: [x, bottom, z], to: [other.x, bottom, other.z], walls: [next, next], part: 'base' },
      { from: [x, top, z], to: [other.x, top, other.z], walls: [next, next], part: 'rim' },
    ];
  });
};

export interface Flap {
  /** The edge it turns around, then its free edge. The two ends come in the same order. */
  hinge: readonly [Triple, Triple];
  tips: readonly [Triple, Triple];
  color: string;
}

/** The four flaps: left, right, back, front. */
export const flapsOf = (box: SceneBox, around = 0): readonly [Flap, Flap, Flap, Flap] => {
  const { left, right, top, back, front } = wallsOf(box, around);
  const { out, up } = flapOf(box);
  const tip = top + up;
  return [
    { hinge: [[left, top, back], [left, top, front]], tips: [[left - out, tip, back], [left - out, tip, front]], color: INSIDE.flapLeft },
    { hinge: [[right, top, back], [right, top, front]], tips: [[right + out, tip, back], [right + out, tip, front]], color: INSIDE.flapLeft },
    { hinge: [[left, top, back], [right, top, back]], tips: [[left, tip, back - out], [right, tip, back - out]], color: INSIDE.flapRight },
    { hinge: [[left, top, front], [right, top, front]], tips: [[left, tip, front + out], [right, tip, front + out]], color: INSIDE.flapRight },
  ];
};

/** How much of each flap is shown, from 0 to 1. On the side of the viewer it would hide the items: it fades out. */
export const flapsShown = (toCamera: Triple): readonly [number, number, number, number] => {
  const shown = (towardsViewer: number): number => 1 - smooth(0.02, 0.14, towardsViewer);
  return [shown(-toCamera[0]), shown(toCamera[0]), shown(-toCamera[2]), shown(toCamera[2])];
};

/** A word lying flat on the ground, along one side of the box. */
export interface GroundWord {
  center: Triple;
  /** Height of the letters, with the space above and below them. */
  size: number;
  /** From 0 to 1: only the side one looks at is named. */
  shown: number;
}

export const groundWords = (box: SceneBox, toCamera: Triple): { front: GroundWord; back: GroundWord } => {
  const around = box.length + box.width;
  const size = 0.08 * around;
  const [, , backFlap, frontFlap] = flapsShown(toCamera);
  // Just outside the flap of that side when it is there, closer to the wall otherwise.
  const gap = (flap: number): number => mix(0.095 * around, flapOf(box).out + size * 0.75, flap);
  const front = smooth(-0.14, -0.02, toCamera[2]);
  return {
    front: { center: [box.length / 2, 0, box.width + gap(frontFlap)], size, shown: front },
    back: { center: [box.length / 2, 0, -gap(backFlap)], size, shown: 1 - front },
  };
};
