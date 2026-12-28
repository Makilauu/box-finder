// How much room is left around the products once they are packed.
import type { PackingPlan, Size } from './types.ts';
import { UNITS_PER } from '../packing/units.ts';

/** Boxes are made to within 3 mm: with less room than that, a box that works on paper may not work in the hand. */
export const TOLERANCE = 3 * UNITS_PER.mm;

/**
 * The least room left along one side of the fullest box, beyond the gap asked
 * for at the walls. null when it is more than the tolerance, or not known.
 */
export const tightRoom = (plan: PackingPlan, box: Size, margin: number): number | null => {
  const rooms = plan.contents.flatMap(({ items }) => {
    if (items.length === 0) return [];
    const end = (side: 'x' | 'y' | 'z', size: keyof Size) => Math.max(...items.map((item) => item[side] + item[size]));
    return [box.length - margin - end('x', 'length'), box.width - margin - end('y', 'width'), box.height - margin - end('z', 'height')];
  });
  const least = Math.min(...rooms);
  return rooms.length > 0 && least < TOLERANCE ? Math.max(0, least) : null;
};
