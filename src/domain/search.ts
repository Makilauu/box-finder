// From a checked order and a list of boxes to the boxes that work.
import { rank } from '../packing/client.ts';
import type { OrderLine, VerticalSide } from '../packing/types.ts';
import { canEnter } from '../packing/model.ts';
import { sizeOf } from './boxes.ts';
import { orderLines } from './order.ts';
import type { Blocker, Box, Order, Search, Size } from './types.ts';

/** Two searches with the same key give the same answer. */
export const searchKey = (order: Order, boxes: readonly Box[], margin: number): string =>
  JSON.stringify([
    order.products.map((p) => [p.length, p.width, p.height, p.quantity, p.upright]),
    order.shipments,
    margin,
    boxes.map((box) => [box.id, ...Object.values(sizeOf(box))]),
  ]);

const ANY_SIDE: VerticalSide[] = ['height', 'width', 'length'];

const volume = ({ length, width, height }: Size): number => length * width * height;
const largest = (sizes: readonly Size[]): Size => sizes.reduce((a, b) => (volume(b) > volume(a) ? b : a));

/** The side to blame, in the box that comes closest: sides and rooms both sorted, the pair that misses by the most. */
const closestMiss = (line: OrderLine, sizes: readonly Size[], margin: number): Pick<Blocker, 'side' | 'room' | 'closest'> => {
  const sides = [line.length, line.width, line.height].sort((a, b) => b - a);
  const misses = sizes.map((closest) => {
    const rooms = [closest.length, closest.width, closest.height].map((room) => room - 2 * margin).sort((a, b) => b - a);
    const pairs = sides.map((side, i) => ({ side, room: rooms[i], closest, by: side - rooms[i] }));
    // Several sides too long, or one only: the second box is closer.
    return { ...pairs.reduce((a, b) => (b.by > a.by ? b : a)), all: pairs.reduce((sum, { by }) => sum + Math.max(0, by), 0) };
  });
  const { side, room, closest } = misses.reduce((a, b) => (b.by - a.by || b.all - a.all) < 0 ? b : a);
  return { side, room: Math.max(0, room), closest };
};

/** For each product that goes in none of the boxes, the reason. When each has a box of its own but no box takes them all, says so for all. */
const findBlockers = (lines: readonly OrderLine[], boxes: readonly Box[], margin: number): Blocker[] => {
  const sizes = boxes.map(sizeOf);
  const goesIn = (line: OrderLine, gap: number) => sizes.some((size) => canEnter(line, size, gap));
  const alone = lines.flatMap((line, product): Blocker[] => {
    if (goesIn(line, margin)) return [];
    const free = { ...line, vertical: ANY_SIDE };
    if (goesIn(free, margin)) {
      const closest = sizes.reduce((a, b) => (b.height > a.height ? b : a));
      return [{ product, reason: 'upright', side: line.height, room: Math.max(0, closest.height - 2 * margin), closest }];
    }
    return [{ product, reason: goesIn(line, 0) || goesIn(free, 0) ? 'gap' : 'size', ...closestMiss(line, sizes, margin) }];
  });
  if (alone.length > 0) return alone;
  return lines.map((line, product) => ({ product, reason: 'together', side: Math.max(line.length, line.width, line.height), room: 0, closest: largest(sizes) }));
};

/** The size of a box in which each product of the order would go, one at a time: what to add when no box works. */
export const smallestBox = ({ products }: Pick<Order, 'products'>, margin: number): Size => {
  const lying = products.map(({ length, width, height, upright }) => {
    const [small, medium, large] = (upright ? [height, Math.min(length, width), Math.max(length, width)] : [length, width, height].sort((a, b) => a - b));
    return { length: large, width: medium, height: small };
  });
  const most = (side: keyof Size) => Math.max(...lying.map((size) => size[side])) + 2 * margin;
  return { length: most('length'), width: most('width'), height: most('height') };
};

export const searchBoxes = async (order: Order, boxes: readonly Box[], margin: number): Promise<Search> => {
  const lines = orderLines(order);
  const sizes = boxes.map(sizeOf);
  const summaries = await rank({ order: lines, boxes: sizes, margin });
  return {
    order,
    margin,
    key: searchKey(order, boxes, margin),
    results: summaries.map(({ index, boxes: count, fill }) => ({ box: boxes[index], size: sizes[index], boxes: count, fill })),
    blockers: summaries.length === 0 && boxes.length > 0 ? findBlockers(lines, boxes, margin) : [],
  };
};
