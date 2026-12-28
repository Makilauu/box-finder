// Vocabulary shared by the whole app. The engine has its own in packing/types.ts.
import type { PackingPlan } from '../packing/types.ts';
import type { LengthUnit } from '../packing/units.ts';

export type { LengthUnit };
export type Language = 'en' | 'fr';
export type Currency = 'CHF' | 'EUR' | 'USD' | 'GBP';
export type Vat = 'excluded' | 'included';

/** What one can choose, in the order of the lists on the screens. */
export const UNITS: readonly LengthUnit[] = ['cm', 'mm', 'in'];
export const CURRENCIES: readonly Currency[] = ['CHF', 'EUR', 'USD', 'GBP'];

/** Three sizes in engine units (whole numbers, see packing/units.ts). */
export interface Size {
  length: number;
  width: number;
  height: number;
}

export const SIDES = ['length', 'width', 'height'] as const;
export type Side = (typeof SIDES)[number];

/**
 * A box of the user's list, sizes measured inside. Same shape as in version 1,
 * so the lists saved in browsers since 2025 still load.
 */
export interface Box {
  id: string;
  /** Name or reference. Empty: the size stands for it. */
  name: string;
  /** In `unit`, as typed. Use sizeOf() for engine units. */
  dimensions: Size;
  unit: LengthUnit;
  /** false = kept in the list but never proposed. */
  visible: boolean;
  /** Given with the app, gone as soon as the user has a box of their own. */
  isExample?: boolean;
  /** Price of one box, in the currency of the settings. */
  price?: number;
}

/** A size shown in another unit than the one it was typed in. */
export interface TypedSize {
  /** The text typed, and the unit of the order at that time: the exact size. */
  text: string;
  unit: LengthUnit;
  /** What the field shows instead, rounded. Once the field says anything else, the field wins. */
  shown: string;
}

/** One line of the order, exactly as typed: nothing the user writes is ever changed or lost. */
export interface DraftLine {
  id: string;
  name: string;
  length: string;
  width: string;
  height: string;
  quantity: string;
  /** Never laid on its side. */
  upright: boolean;
  /** Sizes converted by a change of unit. */
  typed?: Partial<Record<keyof Size, TypedSize>>;
}

export interface OrderDraft {
  /** Unit of the sizes typed in the lines. */
  unit: LengthUnit;
  /** How many times the same content is sent. */
  shipments: string;
  lines: DraftLine[];
  /** The gap at the walls for this order alone, in engine units: that of an offer opened again. Usually the one of the settings. */
  margin?: number;
  /** The ready-made order of the first visit. */
  isExample?: boolean;
}

export interface OrderProduct extends Size {
  name: string;
  quantity: number;
  upright: boolean;
}

/** An order that has been checked, in engine units. `products` is the content of ONE shipment. */
export interface Order {
  products: OrderProduct[];
  shipments: number;
}

/** One box that works for the order. */
export interface BoxResult {
  /** Its name and its price follow the list. */
  box: Box;
  /** The size the answer was worked out with, whatever the box has become since. */
  size: Size;
  /** Boxes for ONE shipment. */
  boxes: number;
  /** Product volume over box volume, all boxes together (0 to 1). */
  fill: number;
}

/** Why a product goes in none of the boxes. */
export interface Blocker {
  /** Position in order.products. */
  product: number;
  /**
   * size: too big for every box, however it is turned;
   * upright: it would go in lying down;
   * gap: it would go in without the gap at the walls;
   * together: it has a box, but no single box takes the whole order.
   */
  reason: 'size' | 'upright' | 'gap' | 'together';
  /** The side that does not go in, and the most room found for it, in units. */
  side: number;
  room: number;
  /** The box that comes closest, the one with that room. */
  closest: Size;
}

/** What a search answered, with everything it was based on. */
export interface Search {
  order: Order;
  margin: number;
  /** Changes when the order, the gap or the boxes in use change: tells when a result is out of date. */
  key: string;
  /** Best first: fewest boxes, then the smallest box. */
  results: BoxResult[];
  /** Only when there is no result. */
  blockers: Blocker[];
}

export type { PackingPlan };
