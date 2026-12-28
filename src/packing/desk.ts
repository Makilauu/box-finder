// What is asked of the engine and what it answers. The same code runs in the
// worker, or in the page where the browser has no worker (tests, old browsers).
import { planBox, rankBoxes, type RankedBox } from './index.ts';
import type { BoxSize, OrderLine, PackingPlan } from './types.ts';

export interface PackingRequest {
  order: OrderLine[];
  boxes: BoxSize[];
  /** Gap to leave at each wall. */
  margin: number;
}

/** What a list of boxes shows. The drawing and the steps of a box are asked for separately. */
export interface PlanSummary {
  /** Position of the box in the request. */
  index: number;
  boxes: number;
  fill: number;
}

export type Question =
  | { id: number; kind: 'rank'; request: PackingRequest }
  | { id: number; kind: 'plan'; order: OrderLine[]; box: BoxSize; margin: number };

export type Answer =
  | { id: number; kind: 'rank'; summaries: PlanSummary[] }
  | { id: number; kind: 'plan'; plan: PackingPlan | null }
  | { id: number; kind: 'error'; message: string };

/** What the worker says once it is up, before any answer. */
export type Ready = 'ready';

const summary = ({ index, plan: { boxes, fill } }: RankedBox): PlanSummary => ({ index, boxes, fill });

export const answer = (question: Question): Answer => {
  const { id } = question;
  try {
    if (question.kind === 'rank') {
      const { order, boxes, margin } = question.request;
      return { id, kind: 'rank', summaries: rankBoxes(order, boxes, margin).map(summary) };
    }
    return { id, kind: 'plan', plan: planBox(question.order, question.box, question.margin) };
  } catch (error) {
    return { id, kind: 'error', message: error instanceof Error ? error.message : String(error) };
  }
};
