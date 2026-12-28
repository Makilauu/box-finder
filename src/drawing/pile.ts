// The products lying around before they are packed. Pure geometry, like
// iso.ts: sizes and a frame in, pieces to draw and captions out.
import { arrange, COS30, type Edges } from './arrange.ts';
import type { Shape } from './boxDrawing.ts';
import { backToFront, faces, isometric, type Project } from './iso.ts';
import { numbersOn } from './numbers.ts';
import { NUMBERED_FROM } from './patterns.ts';
import { skinOf } from './skins.ts';
import { drawnOf, type Group, MOST_PIECES, type PilePiece, type PileProduct, waysToStack } from './stacks.ts';

export type { PileProduct };

export interface Frame {
  width: number;
  height: number;
}

/** "×45", next to a product of which only some pieces are drawn. */
export interface PileCaption {
  product: number;
  text: string;
  /** Middle of the text, and bottom of its letters. */
  x: number;
  y: number;
  size: number;
}

export interface Pile {
  /** In painting order: whatever hides something comes after it. */
  pieces: PilePiece[];
  captions: PileCaption[];
  /** Pixels per unit. */
  scale: number;
  project: Project;
}

/** Room left around the picture, for the thickness of the lines. */
const PADDING = 3;
/** One piece alone never takes more than this share of the frame. */
const LARGEST_PIECE = 0.16;
/** Longest side of the smallest pieces, in pixels: next to a long tube, screws are drawn larger than they are. */
const SMALLEST_PIECE = 9;
/** Beyond this, a wider frame does not spread the products out: the same picture on a phone and on a computer. */
const WIDEST = 1.17;
/** Width of a character and height of a digit, compared with the size of the letters. */
const LETTER = 0.6;
const DIGIT = 0.72;

const captionSize = ({ height }: Frame, products: number): number => (height < 300 ? 14 : products < 8 ? 20 : 16);

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Does a group cover a part of this box? They are compared along the edges of a cuboid, which only go three ways, and in height. */
const covers = ({ x, y, length, width, height }: Group, box: Box, scale: number, [x0, y0]: readonly [number, number]): boolean => {
  const [left, right] = [(box.left - x0) / scale / COS30, (box.right - x0) / scale / COS30];
  const [top, bottom] = [(box.top - y0) / scale, (box.bottom - y0) / scale];
  return right > x - y - width && left < x + length - y &&
    bottom + right / 2 > x - height && top + left / 2 < x + length &&
    bottom - left / 2 > y - height && top - right / 2 < y + width &&
    bottom > (x + y) / 2 - height && top < (x + length + y + width) / 2;
};

/** Where "×45" can be written around a group: along its front edges, under its corner, on its sides, above it. */
const placesAround = ({ x, y, length, width, height }: Group, w: number, h: number, project: Project): Box[] => {
  const box = (middle: number, top: number): Box => ({ left: middle - w / 2, right: middle + w / 2, top, bottom: top + h });
  const [leftX, leftY] = project(x, y + width, height / 2);
  const [rightX, rightY] = project(x + length, y, height / 2);
  const [frontX, frontY] = project(x + length, y + width, 0);
  const [backX, backY] = project(x, y, height);
  return [
    ...[0.5, 0.25, 0.75, 0].flatMap((share) => {
      const [ax, ay] = project(x + length, y + width * share, 0);
      const [bx, by] = project(x + length * share, y + width, 0);
      return [box(ax + w / 2 + 4, ay + 3), box(bx - w / 2 - 4, by + 3)];
    }),
    box(frontX, frontY + 6),
    box(rightX + w / 2 + 6, rightY - h / 2),
    box(leftX - w / 2 - 6, leftY - h / 2),
    box(backX, backY - h - 6),
  ];
};

/**
 * "×45" on the free ground next to each product that is not entirely drawn.
 * In a crowd there may be no room left: better nothing than something nobody
 * can read, since the number on the product leads to its line in the order.
 */
const captionsFor = (groups: readonly Group[], project: Project, scale: number, frame: Frame, size: number): PileCaption[] => {
  const written: Box[] = [];
  return groups.filter(({ quantity, pieces }) => quantity > pieces.length).flatMap((group) => {
    const text = `×${group.quantity}`;
    const free = placesAround(group, text.length * size * LETTER, size * DIGIT, project).find((place) =>
      place.left >= 0 && place.right <= frame.width && place.top >= 0 && place.bottom <= frame.height &&
      !written.some((other) => overlap(place, other)) && !groups.some((other) => covers(other, place, scale, project(0, 0, 0))));
    if (!free) return [];
    written.push(free);
    return [{ product: group.product, text, x: (free.left + free.right) / 2, y: free.bottom, size }];
  });
};

const volume = ({ length, width, height }: PileProduct): number => length * width * height;
/** Room one piece takes on the screen, at scale 1. */
const pieceArea = ({ length, width, height }: PileProduct): number => (length * width + length * height + width * height) / Math.sqrt(3);

/** Places a few pieces of each product in the frame. In a crowd of products, only the largest are drawn. */
export const pile = (products: readonly PileProduct[], frame: Frame): Pile => {
  if (products.length === 0) return { pieces: [], captions: [], scale: 1, project: isometric(1, 0, 0) };
  const shown = products.length > MOST_PIECES ? [...products].sort((a, b) => volume(b) - volume(a)).slice(0, MOST_PIECES) : products;
  const count = ({ quantity }: PileProduct) => drawnOf(quantity, shown.length);
  const size = captionSize(frame, shown.length);
  const below = shown.some((product) => product.quantity > count(product)) ? size : 0;
  const shape = { width: Math.min(frame.width, frame.height * WIDEST), height: frame.height };
  const scaleFor = (edges: Edges): number => Math.min(
    (frame.width - 2 * PADDING) / (edges.right - edges.left),
    (frame.height - 2 * PADDING - below) / (edges.bottom - edges.top),
    Math.sqrt((LARGEST_PIECE * frame.width * frame.height) / Math.max(...shown.map(pieceArea))),
  );
  const place = (list: readonly PileProduct[]) => arrange(list.map((product) => waysToStack(product, count(product))), shape);

  let { groups, edges } = place(shown);
  const smallest = SMALLEST_PIECE / scaleFor(edges);
  if (shown.some(({ length, width, height }) => Math.max(length, width, height) < smallest)) {
    ({ groups, edges } = place(shown.map((product): PileProduct => {
      const zoom = Math.max(1, smallest / Math.max(product.length, product.width, product.height));
      return { ...product, length: product.length * zoom, width: product.width * zoom, height: product.height * zoom };
    })));
  }

  const scale = scaleFor(edges);
  const project = isometric(
    scale,
    (frame.width - (edges.right + edges.left) * scale) / 2,
    (frame.height - below - (edges.bottom + edges.top) * scale) / 2,
  );
  const pieces = groups.flatMap((group) => group.pieces.map((piece) => ({ ...piece, x: piece.x + group.x, y: piece.y + group.y })));
  return { pieces: backToFront(pieces), captions: captionsFor(groups, project, scale, frame, size), scale, project };
};

/** The pieces of each product. */
const byProduct = (pieces: readonly PilePiece[]): PilePiece[][] => {
  const products = new Map<number, PilePiece[]>();
  for (const piece of pieces) products.set(piece.product, [...products.get(piece.product) ?? [], piece]);
  return [...products.values()];
};

/** The pile as plain shapes, like the open boxes of boxDrawing.ts. */
export const drawPile = (products: readonly PileProduct[], frame: Frame): Shape[] => {
  const placed = pile(products, frame);
  const { scale, project } = placed;
  const shapes = placed.pieces.flatMap((piece): Shape[] => {
    const { faces: fills, edge } = skinOf(piece.product);
    const face = faces(project, piece);
    // Thin lines on small pieces: they would be nothing but lines.
    const width = Math.max(0.5, Math.min(2, Math.min(piece.length, piece.width, piece.height) * scale * 0.12));
    return [face.top, face.left, face.right].map((points, i) => ({ kind: 'polygon', points, fill: fills[i], stroke: edge, width }));
  });
  if (products.length >= NUMBERED_FROM) shapes.push(...numbersOn(byProduct(placed.pieces), { ...frame, scale, project }));
  return [...shapes, ...placed.captions.map(({ x, y, size, text }): Shape => ({ kind: 'caption', x, y, size, text }))];
};
