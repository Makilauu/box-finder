import { useMemo, useState } from 'react';
import { groupsOf } from '../../packing/groups.ts';
import type { PackingPlan } from '../../domain/types.ts';

/** Which of the boxes of a shipment one looks at. Another plan starts again from the first box. */
export const useGroup = (plan: PackingPlan | null, planKey: string) => {
  const [chosen, setChosen] = useState({ planKey, group: 0 });
  const groups = useMemo(() => groupsOf(plan?.contents ?? []), [plan]);
  return {
    groups,
    group: chosen.planKey === planKey ? chosen.group : 0,
    setGroup: (group: number) => setChosen({ planKey, group }),
  };
};
