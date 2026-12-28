// A product next to the box it does not go in: one sees at a glance what is
// too big. Pure geometry, like iso.ts.
import type { Size } from '../domain/types.ts';
import { type Cuboid, extent, isometric, type Project } from './iso.ts';

const COS30 = Math.sqrt(3) / 2;
/** Room for a figure, in pixels: on the ground between the two, and around the picture. */
const BETWEEN = 58;
const AROUND = 62;

/**
 * `piece` is sized the way it is shown. To compare lengths it lies in front of
 * the box, along it; to compare heights it stands on its left, on the same line.
 */
export const besideBox = (box: Size, piece: Size, along: 'length' | 'height', width: number, height: number): { project: Project; piece: Cuboid; scale: number } => {
  const e = extent(box);
  const place = (scale: number) => {
    const between = scale === Infinity ? 0 : BETWEEN / scale;
    const nearer = (box.length - piece.width + between) / 2;
    const [x, y] = along === 'length'
      ? [(box.length - piece.length) / 2, box.width + piece.height + between] // the piece hides the ground behind it, over its own height
      : [nearer - piece.length - between, box.width + nearer];
    const left = Math.max(e.left, (y + piece.width - x) * COS30);
    const right = Math.max(e.right, (x + piece.length - y) * COS30);
    const top = Math.max(e.top, piece.height - (x + y) / 2);
    const bottom = Math.max(e.bottom, (x + piece.length + y + piece.width) / 2);
    const next = Math.min((width - 2 * AROUND) / (left + right), (height - AROUND - 8) / (top + bottom));
    return { x, y, scale: next, project: isometric(next, (width - (left + right) * next) / 2 + left * next, 8 + top * next) };
  };
  // The room for a figure is the same at any scale: a few rounds find the right one.
  let placed = place(Infinity);
  for (let round = 0; round < 12; round++) placed = place(placed.scale);
  return { project: placed.project, scale: placed.scale, piece: { ...piece, x: placed.x, y: placed.y, z: 0 } };
};
