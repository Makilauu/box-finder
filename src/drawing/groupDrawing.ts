// The boxes of one choice, side by side on the same ground: what the client
// compares. Boxes with the same content are drawn once, with "×20" under them.
import type { Size } from '../domain/types.ts';
import type { PackedBox } from '../packing/types.ts';
import { drawBoxAt, type Shape } from './boxDrawing.ts';
import { extent, isometric } from './iso.ts';

const MOST_DRAWN = 3;
const GAP = 8;
const CAPTION = 18;
/** Between the boxes and the captions. */
const CAPTION_GAP = 4;
/** Width of a figure in the captions, for letters of size 1. */
const FIGURE = 0.66;

interface Room {
  width: number;
  height: number;
  /** Size of the captions: larger in a drawing that is shown small. */
  caption?: number;
}

export interface GroupFrame extends Room {
  /** Thickness of the box edges. */
  line?: number;
  /** Same scale for several groups: the smallest of their groupScale(). */
  maxScale?: number;
}

/** What is needed of a plan: how each kind of box is filled, and how many times. */
export type Contents = readonly Pick<PackedBox, 'repeat' | 'items'>[];

const captionsOf = (contents: Contents): string[] => {
  const captions = contents.slice(0, MOST_DRAWN).map(({ repeat }) => (repeat > 1 ? `×${repeat}` : ''));
  if (contents.length > MOST_DRAWN) {
    // One box is drawn, "+5" counts all those that come after it.
    const last = MOST_DRAWN - 1;
    captions[last] = `+${contents.slice(last).reduce((sum, { repeat }) => sum + repeat, 0) - 1}`;
  }
  return captions;
};

const captionRoom = (contents: Contents, caption: number): number => (captionsOf(contents).some(Boolean) ? caption + CAPTION_GAP : 0);

/** The largest scale at which these boxes fit in the frame. */
export const groupScale = (size: Size, contents: Contents, { width, height, caption = CAPTION }: Room): number => {
  const e = extent(size);
  const count = Math.max(1, Math.min(MOST_DRAWN, contents.length));
  return Math.min((width - GAP * (count + 1)) / (count * (e.left + e.right)), (height - 2 * GAP - captionRoom(contents, caption)) / (e.top + e.bottom));
};

/** The height these boxes take at a given scale: a frame no taller than that leaves no empty room above them. */
export const groupHeight = (size: Size, contents: Contents, scale: number, caption = CAPTION): number => {
  const e = extent(size);
  return (e.top + e.bottom) * scale + 2 * GAP + captionRoom(contents, caption);
};

export const drawGroup = (size: Size, contents: Contents, frame: GroupFrame): Shape[] => {
  const scale = Math.min(frame.maxScale ?? Infinity, groupScale(size, contents, frame));
  const e = extent(size);
  const drawn = contents.length > 0 ? contents.slice(0, MOST_DRAWN) : [{ repeat: 1, items: [] }];
  const captions = captionsOf(contents);
  const each = (e.left + e.right) * scale;
  // Captions must not run into each other: small boxes stand further apart, and long counts are written smaller.
  const longest = Math.max(0, ...captions.map((text) => text.length)) * FIGURE;
  const letters = Math.min(frame.caption ?? CAPTION, longest > 0 ? (frame.width / drawn.length - GAP) / longest : Infinity);
  const step = Math.max(each, longest * letters) + GAP;
  const start = (frame.width - step * (drawn.length - 1) - each) / 2;
  const ground = frame.height - GAP - captionRoom(contents, frame.caption ?? CAPTION) - e.bottom * scale;
  return drawn.flatMap(({ items }, i): Shape[] => {
    const left = start + i * step;
    // No numbers: at this size they would hide what they are written on.
    const shapes = drawBoxAt(size, items, isometric(scale, left + e.left * scale, ground), frame);
    const caption = captions[i];
    return caption ? [...shapes, { kind: 'caption', x: left + each / 2, y: frame.height - 4, size: letters, text: caption }] : shapes;
  });
};
