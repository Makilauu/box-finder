import { type Model, usableLength } from './model.ts';

// "No method can use fewer boxes than this". Volume alone says little when the
// pieces are big: two pieces taller than half the box never share a column.
// Each function below replaces a size by a share of the box side such that
// pieces lined up along that side never add up to more than 1 (Fekete &
// Schepers call them dual feasible functions). The best mix gives the bound.
type Share = (size: number, side: number) => number;

const plain: Share = (size, side) => size / side;

const rounded = (k: number): Share => (size, side) => {
  const scaled = (k + 1) * size;
  return scaled % side === 0 ? size / side : Math.floor(scaled / side) / k;
};

const bigOrNothing = (limit: number): Share => (size, side) => {
  const share = size / side;
  if (share > 1 - limit) return 1;
  return share < limit ? 0 : share;
};

const SHARES: Share[] = [
  plain, rounded(1), rounded(2), rounded(3),
  bigOrNothing(0.4), bigOrNothing(1 / 3), bigOrNothing(0.25), bigOrNothing(0.15),
];

export const minimumBoxes = (model: Model): number => {
  // Pieces lined up from a corner never reach further than these lengths.
  const X = usableLength(model.reach[0], model.X);
  const Y = usableLength(model.reach[1], model.Y);
  const Z = usableLength(model.reach[2], model.Z);
  let bound = 1;
  for (const fx of SHARES) {
    for (const fy of SHARES) {
      for (const fz of SHARES) {
        let total = 0;
        for (const item of model.items) {
          let share = Infinity;
          for (const p of item.poses) share = Math.min(share, fx(p.dx, X) * fy(p.dy, Y) * fz(p.dz, Z));
          total += share * item.quantity;
          if (share > 0) bound = Math.max(bound, Math.ceil(item.quantity / Math.floor(1 / share + 1e-9)));
        }
        bound = Math.max(bound, Math.ceil(total - 1e-9));
      }
    }
  }
  return bound;
};
