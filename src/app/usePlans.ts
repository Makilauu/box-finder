import { useEffect, useMemo, useState } from 'react';
import { orderLines } from '../domain/order.ts';
import type { Order, PackingPlan, Size } from '../domain/types.ts';
import { plan } from '../packing/client.ts';
import type { BoxSize, OrderLine } from '../packing/types.ts';

/** undefined: being worked out. null: the order does not go in this box. 'failed': the calculation stopped, or its file never came. */
export type MaybePlan = PackingPlan | null | undefined | 'failed';

/** The plan itself, when there is one. */
export const planOf = (maybe: MaybePlan): PackingPlan | null => (typeof maybe === 'object' ? maybe : null);

/** How ONE shipment of the order goes in each of these boxes. Plans arrive one by one. */
export const usePlans = (order: Order | null, sizes: readonly Size[], margin: number): readonly MaybePlan[] => {
  // Everything the plans depend on, as a text: a new object with the same content starts nothing again.
  const key = JSON.stringify({
    lines: order ? orderLines(order) : [],
    boxes: sizes.map(({ length, width, height }): BoxSize => ({ length, width, height })),
    margin,
  });
  const [known, setKnown] = useState<{ key: string; plans: MaybePlan[] }>({ key: '', plans: [] });
  useEffect(() => {
    let wanted = true;
    const { lines, boxes, margin: gap } = JSON.parse(key) as { lines: OrderLine[]; boxes: BoxSize[]; margin: number };
    if (lines.length === 0) return undefined;
    boxes.forEach((box, i) => {
      const keep = (result: MaybePlan) => {
        if (!wanted) return;
        setKnown((current) => {
          const plans = current.key === key ? [...current.plans] : [];
          plans[i] = result;
          return { key, plans };
        });
      };
      plan(lines, box, gap).then(keep, () => keep('failed'));
    });
    return () => {
      wanted = false;
    };
  }, [key]);
  const count = sizes.length;
  return useMemo(() => Array.from({ length: count }, (_, i) => (known.key === key ? known.plans[i] : undefined)), [known, key, count]);
};

export const usePlan = (order: Order | null, size: Size | null, margin: number): MaybePlan => usePlans(order, size ? [size] : [], margin)[0];
