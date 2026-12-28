// The shape of a step. Items that go in together are drawn as one thing: an outline around them all, seams between
// them, and arrows down to their place.
import { dot, type Triple } from '../drawing/maths.ts';
import type { Block } from '../drawing/badges.ts';
import { axesOf, VIEW_ANGLES } from './camera.ts';
import type { SceneContent } from './content.ts';

export interface Segment {
  from: Triple;
  to: Triple;
}

export interface StepShape {
  /** Around the place of the items, on the level where they will stand. */
  base: Segment[];
  /** Between two items, on the same level. */
  seams: Segment[];
  /** Every outer edge of the whole, from bottom to top. */
  edges: Segment[];
  /** Middle of the place of each separate group: an arrow comes down there. */
  feet: Triple[];
}

/** With more groups than this, one arrow for all of them. */
const MOST_ARROWS = 6;
const X = 0;
const Z = 2;

/** Along a line, an item begins or ends on one side of it. */
interface Mark {
  at: number;
  item: number;
  side: 0 | 1;
  begins: boolean;
}

/** All the lines on which the items have a side, with what lies along each of them. */
const linesOf = (items: readonly Block[], along: 0 | 2, across: 0 | 2): Map<number, Mark[]> => {
  const lines = new Map<number, Mark[]>();
  items.forEach(({ from, to }, item) => {
    for (const [line, side] of [[to[across], 0], [from[across], 1]] as const) {
      let marks = lines.get(line);
      if (!marks) lines.set(line, (marks = []));
      marks.push({ at: from[along], item, side, begins: true }, { at: to[along], item, side, begins: false });
    }
  });
  return lines;
};

/** Which items belong together: each one starts alone, and joining two of them joins all their friends. */
const createGroups = (count: number) => {
  const parents = Array.from({ length: count }, (_, i) => i);
  const headOf = (item: number): number => {
    let head = item;
    while (parents[head] !== head) {
      parents[head] = parents[parents[head]];
      head = parents[head];
    }
    return head;
  };
  return {
    headOf,
    join: (a: number, b: number): void => {
      parents[headOf(a)] = headOf(b);
    },
  };
};

interface Floor {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const around = (a: Floor, b: Floor): Floor =>
  ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) });

/** The items of a step all stand on the same level and have the same height. */
export const shapeOf = (items: readonly Block[]): StepShape => {
  const { from: [, bottom], to: [, top] } = items[0];
  const base: Segment[] = [];
  const seams: Segment[] = [];
  const posts: Segment[] = [];
  const groups = createGroups(items.length);

  // One walk along each line is enough, however many items there are. Taken on one side only, the line is part of the
  // outline; taken on both sides, it is a seam between two items.
  for (const [along, across] of [[Z, X], [X, Z]] as const) {
    const point = (at: number, line: number, y: number): Triple => (along === X ? [at, y, line] : [line, y, at]);
    for (const [line, marks] of linesOf(items, along, across)) {
      marks.sort((a, b) => a.at - b.at);
      const present: [number | null, number | null] = [null, null];
      let sides = 0;
      let start = 0;
      for (let i = 0; i < marks.length;) {
        const { at } = marks[i];
        for (; i < marks.length && marks[i].at === at; i++) {
          const { item, side, begins } = marks[i];
          if (begins) present[side] = item;
          else if (present[side] === item) present[side] = null;
        }
        const [left, right] = present;
        const now = Number(left !== null) + Number(right !== null);
        if (left !== null && right !== null) groups.join(left, right);
        if (now === sides) continue;
        if (sides > 0) (sides === 1 ? base : seams).push({ from: point(start, line, bottom), to: point(at, line, bottom) });
        // Each corner of the outline is the end of one side along the length.
        if (sides === 1 && along === X) {
          for (const end of [start, at]) posts.push({ from: point(end, line, bottom), to: point(end, line, top) });
        }
        sides = now;
        start = at;
      }
    }
  }

  const floors = new Map<number, Floor>();
  items.forEach(({ from, to }, item) => {
    const floor = { x0: from[X], x1: to[X], z0: from[Z], z1: to[Z] };
    const head = groups.headOf(item);
    const known = floors.get(head);
    floors.set(head, known ? around(known, floor) : floor);
  });
  const all = [...floors.values()];
  const pointed = all.length > MOST_ARROWS ? [all.reduce(around)] : all;

  const raise = ([x, , z]: Triple): Triple => [x, top, z];
  return {
    base,
    seams,
    edges: [...base, ...base.map(({ from, to }) => ({ from: raise(from), to: raise(to) })), ...posts],
    feet: pointed.map(({ x0, x1, z0, z1 }) => [(x0 + x1) / 2, bottom, (z0 + z1) / 2]),
  };
};

/** How high above its place each step is lifted. */
export interface Lifts {
  /** Height of the highest thing shown: the items that wait above the box. */
  top: number;
  /** While the step waits over its place. */
  waiting: number[];
  /** To be added to it at the beginning, when the step comes in from outside the picture. */
  coming: number[];
}

export const liftsOf = ({ box, items, steps, tallest }: SceneContent): Lifts => {
  const firsts = steps.map(([first]) => items[first]);
  const highest = firsts.reduce((height, { from, to }) => Math.max(height, to[1] - from[1]), tallest);
  const top = box.height + highest + 0.07 * (box.length + box.width);
  const waiting = firsts.map(({ to }) => top - to[1]);
  // From the angle of the start, the lowest point of the step has to be above everything else.
  const { up } = axesOf(VIEW_ANGLES['3d']);
  const roof = dot([0, top, 0], up);
  const coming = steps.map((step, i) => {
    const lowest = step.reduce((low, item) => {
      const { from, to } = items[item];
      return Math.min(low, dot([to[X], from[1] + waiting[i], to[Z]], up));
    }, Infinity);
    return Math.max(0.3 * box.height, (roof - lowest) / up[1] + 0.15 * box.height);
  });
  return { top, waiting, coming };
};
