// Vocabulary shared by the packing engine. No dependency, no React.
//
// Every length is a WHOLE number of units (see units.ts), never a decimal.
// Axes: x runs along the box length, y along its width (0 = back, the front is
// where you stand), z is the height. Positions are corners, not centres.

/** Which side of a product may point upwards. 'height' = placed the way it was measured. */
export type VerticalSide = 'height' | 'width' | 'length';

/** One line of the order. Quarter turns on the floor are always allowed. */
export interface OrderLine {
  length: number;
  width: number;
  height: number;
  quantity: number;
  vertical: VerticalSide[];
}

/** Inner size of a box. */
export interface BoxSize {
  length: number;
  width: number;
  height: number;
}

export interface PlacedItem {
  product: number; // position of the line in the order, from 0
  x: number;
  y: number;
  z: number;
  length: number; // size along x, once turned
  width: number; // size along y
  height: number; // size along z
}

/** What the packer does in one go: same product, same level, same side up. */
export interface PackingStep {
  product: number;
  level: number; // 1 = on the floor of the box
  /** The side of the product that points upwards: 'height' unless it is turned over. */
  vertical: VerticalSide;
  count: number;
  items: number[]; // positions in PackedBox.items
}

/** One way of filling a box, used `repeat` times in a row. Items follow the steps. */
export interface PackedBox {
  repeat: number;
  count: number; // pieces in the box
  steps: PackingStep[];
  /** Empty above MAX_DRAWN pieces: the steps and their counts stay exact. */
  items: PlacedItem[];
}

export interface PackingPlan {
  boxes: number;
  /** No method can do with fewer boxes than this. */
  lowerBound: number;
  /** Product volume over box volume, all boxes together (0 to 1). */
  fill: number;
  contents: PackedBox[];
}
