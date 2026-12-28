// Shapes for the graphics card. What is repeated (items, lines, arrows, numbers) is drawn in one go, however many
// there are: one shape, and what changes from one copy to the next.
import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, type Vector3,
} from 'three';
import { INK, PATTERNS } from '../drawing/patterns.ts';
import type { Badge } from '../drawing/badges.ts';
import type { Triple } from '../drawing/maths.ts';
import type { BoxEdge, Flap, Panel } from './boxShape.ts';
import type { SceneContent } from './content.ts';
import { colorOf } from './materials.ts';
import type { Segment } from './stepShape.ts';

/** Values of all the copies one after the other, `size` numbers for each. */
type PerCopy = Record<string, { size: number; values: readonly number[] }>;

const repeated = (geometry: InstancedBufferGeometry, count: number, perCopy: PerCopy): InstancedBufferGeometry => {
  for (const [name, { size, values }] of Object.entries(perCopy)) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size));
  }
  geometry.instanceCount = count;
  return geometry;
};

/** Every item, in packing order. */
export const itemGeometry = ({ items, steps }: SceneContent): InstancedBufferGeometry => {
  const cube = new BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(cube.index);
  geometry.setAttribute('position', cube.attributes.position);
  geometry.setAttribute('normal', cube.attributes.normal);
  const packed = steps.flatMap((step, i) => step.map((item) => ({ ...items[item], step: i })));
  return repeated(geometry, packed.length, {
    iCorner: { size: 3, values: packed.flatMap(({ from }) => from) },
    iSize: { size: 3, values: packed.flatMap(({ from, to }) => to.map((end, axis) => end - from[axis])) },
    iPattern: { size: 1, values: packed.map(({ product }) => product % PATTERNS.length) },
    iStep: { size: 1, values: packed.map(({ step }) => step) },
  });
};

const lineGeometry = (segments: readonly Segment[], perCopy: PerCopy): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();
  // From one end to the other, and on both sides: the program gives the line its thickness.
  geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return repeated(geometry, segments.length, {
    iFrom: { size: 3, values: segments.flatMap(({ from }) => from) },
    iTo: { size: 3, values: segments.flatMap(({ to }) => to) },
    ...perCopy,
  });
};

/** Lines that belong to a step, or to a flap: a list for each. */
export const stepLines = (steps: readonly (readonly Segment[])[]): InstancedBufferGeometry =>
  lineGeometry(steps.flat(), { iStep: { size: 1, values: steps.flatMap((segments, i) => segments.map(() => i)) } });

export const flapLines = (flaps: readonly Flap[]): InstancedBufferGeometry =>
  stepLines(flaps.map(({ hinge, tips }) => [
    { from: hinge[0], to: tips[0] },
    { from: tips[0], to: tips[1] },
    { from: tips[1], to: hinge[1] },
  ]));

const PARTS = ['post', 'base', 'rim'] as const;

export const boxLines = (edges: readonly BoxEdge[]): InstancedBufferGeometry =>
  lineGeometry(edges, {
    iWalls: { size: 4, values: edges.flatMap(({ walls }) => walls.flat()) },
    iPart: { size: 1, values: edges.map(({ part }) => PARTS.indexOf(part)) },
  });

export const panelGeometry = (panels: readonly Panel[]): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(panels.flatMap(({ corners }) => corners.flat()), 3));
  geometry.setAttribute('tint', new Float32BufferAttribute(panels.flatMap(({ corners, color }) => corners.flatMap(() => colorOf(color).toArray())), 3));
  geometry.setIndex(panels.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)));
  return geometry;
};

export const flapGeometry = (flaps: readonly Flap[]): BufferGeometry => {
  const geometry = panelGeometry(flaps.map(({ hinge, tips, color }) => ({ corners: [...hinge, tips[1], tips[0]], color })));
  geometry.setAttribute('flap', new Float32BufferAttribute(flaps.flatMap((_, i) => [i, i, i, i]), 1));
  return geometry;
};

/** Arrows of ink on a white one a little larger. `feet`: for each step, the points they come down to. */
export const arrowGeometry = (feet: readonly (readonly Triple[])[]): InstancedBufferGeometry => {
  // Across and along the arrow in pixels, then the end it is measured from: 0 the items, 1 their place.
  type Corner = readonly [number, number, 0 | 1];
  const corners: { at: Corner; color: Vector3 }[] = [];
  const index: number[] = [];
  const add = (color: Vector3, shape: readonly Corner[]): void => {
    const first = corners.length;
    corners.push(...shape.map((at) => ({ at, color })));
    for (let i = 2; i < shape.length; i++) index.push(first, first + i - 1, first + i);
  };
  const shaft = (half: number): Corner[] => [[-half, 0, 0], [half, 0, 0], [half, -20, 1], [-half, -20, 1]];
  const [white, ink] = ['#ffffff', INK].map(colorOf);
  add(white, shaft(8));
  add(white, [[-20.4, -26.4, 1], [20.4, -26.4, 1], [0, 6, 1]]);
  add(ink, shaft(4));
  add(ink, [[-16, -24, 1], [16, -24, 1], [0, 2, 1]]);

  const geometry = new InstancedBufferGeometry();
  // Three.js wants positions: these are worked out by the program.
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(corners.length * 3), 3));
  geometry.setAttribute('offset', new Float32BufferAttribute(corners.flatMap(({ at: [across, along] }) => [across, along]), 2));
  geometry.setAttribute('end', new Float32BufferAttribute(corners.map(({ at }) => at[2]), 1));
  geometry.setAttribute('tint', new Float32BufferAttribute(corners.flatMap(({ color }) => color.toArray()), 3));
  geometry.setIndex(index);
  const all = feet.flat();
  return repeated(geometry, all.length, {
    iFoot: { size: 3, values: all.flat() },
    iStep: { size: 1, values: feet.flatMap((points, i) => points.map(() => i)) },
  });
};

/** A word lying on the ground, one unit long and wide. */
export const wordGeometry = (): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
};

/** A badge ready to be drawn. */
export interface PlacedBadge extends Badge {
  /** Column and row of its number in the picture of the digits. */
  cell: readonly [number, number];
  /** On the step on its way, not on what is packed. */
  coming: boolean;
}

/** Room for `most` badges: they change place each time the box turns. */
export const badgeGeometry = (most: number) => {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const perCopy = (name: string, size: number): InstancedBufferAttribute => {
    const attribute = new InstancedBufferAttribute(new Float32Array(most * size), size);
    geometry.setAttribute(name, attribute);
    return attribute;
  };
  const center = perCopy('iCenter', 3);
  const normal = perCopy('iNormal', 3);
  const radius = perCopy('iRadius', 1);
  const cell = perCopy('iCell', 2);
  const coming = perCopy('iComing', 1);
  return {
    geometry,
    /** `ratio`: pixels of the screen in one of the page. */
    place: (badges: readonly PlacedBadge[], ratio: number): void => {
      badges.slice(0, most).forEach((badge, i) => {
        center.setXYZ(i, ...badge.center);
        normal.setXYZ(i, ...badge.normal);
        radius.setX(i, badge.radius * ratio);
        cell.setXY(i, ...badge.cell);
        coming.setX(i, Number(badge.coming));
      });
      geometry.instanceCount = Math.min(badges.length, most);
      for (const attribute of [center, normal, radius, cell, coming]) attribute.needsUpdate = true;
    },
  };
};
