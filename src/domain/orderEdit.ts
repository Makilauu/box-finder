// What the person does to the order being typed. Each function gives a new
// order; the lines nobody touched stay the same objects, so they are not redrawn.
import { convertLine, emptyLine, isBlank, typedSize } from './order.ts';
import { putBack } from './putBack.ts';
import { type DraftLine, type Language, type OrderDraft, SIDES } from './types.ts';

export const changeLine = (draft: OrderDraft, id: string, changes: Partial<DraftLine>): OrderDraft =>
  ({ ...draft, lines: draft.lines.map((l) => (l.id === id ? { ...l, ...changes } : l)) });

/** There is always a line left to type in. */
export const removeLine = (draft: OrderDraft, id: string): OrderDraft => {
  const lines = draft.lines.filter((l) => l.id !== id);
  return { ...draft, lines: lines.length > 0 ? lines : [emptyLine()] };
};

/** Takes back a removal. `before`: the order just before it, which says where the line was. */
export const putLineBack = (draft: OrderDraft, id: string, before: OrderDraft, language: Language): OrderDraft => {
  const line = before.lines.find((l) => l.id === id);
  if (!line) return draft;
  const lines = draft.lines.every(isBlank) ? [] : draft.lines;
  return { ...draft, lines: putBack(lines, convertLine(line, before.unit, draft.unit, language), before.lines) };
};

/** Has a change of unit rewritten some of the sizes? */
export const isConverted = ({ lines }: OrderDraft): boolean => lines.some((l) => SIDES.some((side) => typedSize(l, side)));

/** Only the unit changes: the numbers are again those that were typed. */
export const keepNumbers = (draft: OrderDraft): OrderDraft => ({
  ...draft,
  lines: draft.lines.map((l) => {
    const { typed: _, ...kept } = l;
    for (const side of SIDES) kept[side] = typedSize(l, side)?.text ?? l[side];
    return kept;
  }),
});
