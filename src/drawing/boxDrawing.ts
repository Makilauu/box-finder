// One open box with its products, as plain shapes. The screens turn them into
// SVG elements, the PDF into SVG text: the drawing is the same.
import type { Size } from '../domain/types.ts';
import type { PlacedItem } from '../packing/types.ts';
import { backToFront, faces, fitBox, openBox, visibleOnly, type Project } from './iso.ts';
import { numbersOn } from './numbers.ts';
import { INK, inkOf, INSIDE } from './patterns.ts';
import { skinOf } from './skins.ts';

export type Shape =
  | { kind: 'polygon'; points: string; fill: string; stroke: string; width: number }
  | { kind: 'line'; points: string; stroke: string; width: number }
  | { kind: 'number'; x: number; y: number; r: number; text: string }
  /** Plain words next to a drawing, such as "×20". `y` is the bottom of the letters. */
  | { kind: 'caption'; x: number; y: number; size: number; text: string };

export interface LookOptions {
  /** Thickness of the box edges. The products use two thirds of it. */
  line?: number;
  /** Black and white, for a label printer. */
  mono?: boolean;
}

export interface BoxDrawingOptions extends LookOptions {
  width: number;
  height: number;
  /** The pieces packed together, in one list each: their number is written on one of them. Without it, no numbers. */
  numbered?: readonly (readonly PlacedItem[])[];
  /** Largest scale allowed, in pixels per unit: gives several boxes the same scale. */
  maxScale?: number;
}

const WHITE_INSIDE = { flapLeft: '#fff', flapRight: '#fff', wallLeft: '#fff', wallRight: '#fff', floor: '#fff' };

/** With more pieces than this in sight, one can no longer tell them apart, and the page would struggle. */
const MOST_PIECES = 2500;

/** The pieces to draw. When there are too many, those of a product on the same level become one block. */
const drawable = (items: readonly PlacedItem[]): readonly PlacedItem[] => {
  const seen = visibleOnly(items);
  if (seen.length <= MOST_PIECES) return seen;
  const blocks = new Map<string, PlacedItem>();
  for (const { product, x, y, z, length, width, height } of items) {
    const key = [product, z, height].join();
    const known = blocks.get(key);
    const [left, back] = [Math.min(x, known?.x ?? x), Math.min(y, known?.y ?? y)];
    const right = Math.max(x + length, known ? known.x + known.length : 0);
    const front = Math.max(y + width, known ? known.y + known.width : 0);
    blocks.set(key, { product, x: left, y: back, z, length: right - left, width: front - back, height });
  }
  return [...blocks.values()];
};

/** An open box and its content, wherever `project` puts them. */
export const drawBoxAt = (size: Size, items: readonly PlacedItem[], project: Project, options: LookOptions): Shape[] => {
  const line = options.line ?? 3;
  const box = openBox(project, size);
  const inside = options.mono ? WHITE_INSIDE : INSIDE;
  const ink = inkOf(options.mono);
  const thin = line * 0.66;
  const shapes: Shape[] = [];
  const area = (points: string, fill: string, stroke = ink, width = line) =>
    shapes.push({ kind: 'polygon', points, fill, stroke, width });
  const edge = (points: string, width = line) => shapes.push({ kind: 'line', points, stroke: ink, width });

  area(box.flapLeft, inside.flapLeft);
  area(box.flapRight, inside.flapRight);
  area(box.wallLeft, inside.wallLeft);
  area(box.wallRight, inside.wallRight);
  area(box.floor, inside.floor);

  for (const item of backToFront(drawable(items))) {
    const { faces: [top, left, right], edge: outline } = skinOf(item.product, options.mono);
    const face = faces(project, item);
    area(face.top, top, outline, thin);
    area(face.left, left, outline, thin);
    area(face.right, right, outline, thin);
  }

  edge(box.postLeft);
  edge(box.postRight);
  edge(box.base);
  // The edges in front of the products: thin, so that they do not cut the pieces in two.
  if (items.length === 0) {
    edge(box.postFront, thin);
    edge(box.rim, thin);
  }
  return shapes;
};

/** One box alone in its frame, as large as it can be. */
export const drawBox = (size: Size, items: readonly PlacedItem[], options: BoxDrawingOptions): { shapes: Shape[]; project: Project; scale: number } => {
  const { width, height, line = 3, maxScale, numbered = [] } = options;
  const { project, scale } = fitBox(size, width, height, line, maxScale);
  return { shapes: [...drawBoxAt(size, items, project, options), ...numbersOn(numbered, { project, scale, width, height })], project, scale };
};

/** The same shapes as SVG text, for the PDF and for tests. */
export const shapesToSvg = (shapes: readonly Shape[]): string =>
  shapes.map((shape) => {
    if (shape.kind === 'polygon') {
      return `<polygon points="${shape.points}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${shape.width}" stroke-linejoin="round"/>`;
    }
    if (shape.kind === 'line') {
      return `<polyline points="${shape.points}" fill="none" stroke="${shape.stroke}" stroke-width="${shape.width}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    if (shape.kind === 'caption') {
      return `<text x="${shape.x.toFixed(1)}" y="${shape.y.toFixed(1)}" font-size="${shape.size}" font-weight="800" text-anchor="middle" fill="${INK}">${shape.text}</text>`;
    }
    return `<circle cx="${shape.x.toFixed(1)}" cy="${shape.y.toFixed(1)}" r="${shape.r.toFixed(1)}" fill="#fff" stroke="${INK}" stroke-width="1.6"/>` +
      `<text x="${shape.x.toFixed(1)}" y="${(shape.y + shape.r * 0.36).toFixed(1)}" font-size="${(shape.r * 1.1).toFixed(1)}" font-weight="800" text-anchor="middle" fill="${INK}">${shape.text}</text>`;
  }).join('');
