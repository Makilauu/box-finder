import { TOLERANCE } from '../packing/model.ts';
import type { BoxSize, OrderLine, PackingPlan } from '../packing/types.ts';

/** Everything a plan must respect, checked piece by piece. All it shares with the engine is the tolerance. */
export const faults = (order: OrderLine[], size: BoxSize, margin: number, plan: PackingPlan): string[] => {
  const found: string[] = [];
  const placed = order.map(() => 0);
  let boxes = 0;
  for (const { repeat, items, steps, count } of plan.contents) {
    boxes += repeat;
    if (count !== items.length) found.push('count');
    items.forEach((a, i) => {
      placed[a.product] += repeat;
      const over = Math.max(a.x + a.length - size.length, a.y + a.width - size.width, a.z + a.height - size.height) + margin;
      if (a.x < margin || a.y < margin || a.z < margin || over > TOLERANCE) found.push('outside the box');
      let resting = a.z === margin ? 1 : 0;
      items.forEach((b, j) => {
        if (i === j) return;
        const ox = Math.min(a.x + a.length, b.x + b.length) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.width, b.y + b.width) - Math.max(a.y, b.y);
        const oz = Math.min(a.z + a.height, b.z + b.height) - Math.max(a.z, b.z);
        if (ox > 0 && oy > 0 && oz > 0) found.push('overlap');
        if (ox > 0 && oy > 0 && j < i && b.z >= a.z + a.height) found.push('under an item that is already there');
        if (ox > 0 && oy > 0 && b.z + b.height === a.z) {
          resting += (ox * oy) / (a.length * a.width);
          if (j > i) found.push('packed before what carries it');
        }
      });
      if (resting < 0.75 - 1e-9) found.push('badly supported');
    });
    const seen = steps.flatMap((step) => step.items);
    if (seen.join() !== items.map((_, i) => i).join()) found.push('order of the items');
    const names = steps.map((step) => {
      const first = items[step.items[0]];
      const same = step.items.every((i) =>
        items[i].product === first.product && items[i].z === first.z && items[i].height === first.height);
      if (!same) found.push('mixed step');
      return [first.product, first.z, first.height].join();
    });
    if (new Set(names).size !== names.length) found.push('step cut in two');
    if (steps.some((step, i) => i > 0 && step.level < steps[i - 1].level)) found.push('top before bottom');
  }
  if (boxes !== plan.boxes) found.push('number of boxes');
  if (placed.join() !== order.map((l) => l.quantity).join()) found.push('quantities');
  return Array.from(new Set(found));
};
