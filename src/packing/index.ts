import type { Rules } from './blocks.ts';
import { minimumBoxes } from './bounds.ts';
import { buildModel, type Model } from './model.ts';
import { type Effort, type Look, search } from './search.ts';
import { toPackedBox } from './steps.ts';
import type { BoxSize, OrderLine, PackingPlan } from './types.ts';

export * from './types.ts';
export * from './units.ts';
// The rest of the app imports model.ts and units.ts directly: this file brings the whole engine with it.
export { canEnter } from './model.ts';
export type { Effort } from './search.ts';

const BRIEF_LOOK: Look = { tries: 16, rounds: 1, work: 40_000, seed: 1 };
const QUICK_LOOK: Look = { tries: 16, rounds: 3, work: 150_000, seed: 1 };
const CAREFUL_LOOK: Look = { tries: 16, rounds: 5, work: 1_000_000, seed: 2 };

/** The plan shown to the user: as few boxes as possible, then as little work as possible. */
const FULL: Effort = { looks: [BRIEF_LOOK, QUICK_LOOK, CAREFUL_LOOK], simplify: 64 };
/** The number of boxes, without looking for the simplest plan. FULL may very rarely save one more on the way. */
const COUNT: Effort = { ...FULL, simplify: 0 };
/** A first idea of the number of boxes. One box too many in less than 1% of the cases, never one too few. */
const QUICK: Effort = { looks: [QUICK_LOOK], simplify: 0 };
/** In a long list, for the boxes that cannot reach the top whatever we find. One box too many in 4% of the cases. */
const BRIEF: Effort = { looks: [BRIEF_LOOK], simplify: 0 };
const LONG_LIST = 40;

// Every piece rests on its whole base, never on pieces much smaller than
// itself, and tall thin pieces never stand alone. The tolerant rules (a quarter
// of the base may overhang) are used only when they save a box.
const SAFE: Rules = { minSupport: 1, slender: false, bigOnSmall: false };
const TOLERANT: Rules = { minSupport: 0.75, slender: true, bigOnSmall: true };

/** The best plan for one kind of box, or null when a product does not fit in it. */
export const planBox = (order: OrderLine[], box: BoxSize, margin: number, effort: Effort = FULL): PackingPlan | null => {
  const model = buildModel(order, box, margin);
  return model && planModel(model, order, box, margin, effort);
};

const planModel = (model: Model, order: OrderLine[], box: BoxSize, margin: number, effort: Effort): PackingPlan | null => {
  let result = search(model, effort, SAFE);
  if (!result) return null;
  if (result.boxes > result.lowerBound) result = search(model, effort, TOLERANT, result.boxes) ?? result;
  const volume = order.reduce((sum, line) => sum + line.quantity * line.length * line.width * line.height, 0);
  return {
    boxes: result.boxes,
    lowerBound: result.lowerBound,
    fill: Math.min(1, volume / (result.boxes * box.length * box.width * box.height)),
    contents: result.path.map(({ blocks, repeat }) => toPackedBox(blocks, model, margin, repeat)),
  };
};

export interface RankedBox {
  /** Position of the box in the list given. */
  index: number;
  plan: PackingPlan;
}

/**
 * Every box that works, best first: fewest boxes, then the smallest box.
 * A quick look at all of them, then a careful one at those that matter: the
 * `careful` first, and any box that could still overtake the leader.
 */
export const rankBoxes = (order: OrderLine[], boxes: BoxSize[], margin: number, careful = 5): RankedBox[] => {
  const volumes = boxes.map(({ length, width, height }) => length * width * height);
  const byRank = (a: RankedBox, b: RankedBox) => a.plan.boxes - b.plan.boxes || volumes[a.index] - volumes[b.index];
  // The most promising first: those after them often have no chance left to reach the top.
  const candidates = boxes
    .flatMap((box, index) => {
      const model = buildModel(order, box, margin);
      return model ? [{ index, model, fewest: minimumBoxes(model) }] : [];
    })
    .sort((a, b) => a.fewest - b.fewest || volumes[a.index] - volumes[b.index]);
  let ranking: RankedBox[] = [];
  for (const { index, model, fewest } of candidates) {
    const last = ranking[careful - 1];
    const tooLate = last !== undefined && (fewest > last.plan.boxes || (fewest === last.plan.boxes && volumes[index] >= volumes[last.index]));
    const plan = planModel(model, order, boxes[index], margin, tooLate && boxes.length > LONG_LIST ? BRIEF : QUICK);
    if (!plan) continue;
    ranking.push({ index, plan });
    ranking.sort(byRank);
  }

  const looked = new Set<number>();
  const lookAgain = (entry: RankedBox): RankedBox => {
    looked.add(entry.index);
    const plan = planBox(order, boxes[entry.index], margin, COUNT);
    return plan && plan.boxes <= entry.plan.boxes ? { index: entry.index, plan } : entry;
  };
  const couldLead = ({ index, plan }: RankedBox): boolean => {
    const leader = ranking[0];
    return plan.lowerBound < plan.boxes &&
      (plan.lowerBound < leader.plan.boxes || (plan.lowerBound === leader.plan.boxes && volumes[index] < volumes[leader.index]));
  };
  ranking = ranking.map((entry, i) => (i < careful || couldLead(entry) ? lookAgain(entry) : entry)).sort(byRank);
  return ranking.map((entry, i) => (i < careful && !looked.has(entry.index) ? lookAgain(entry) : entry)).sort(byRank);
};
