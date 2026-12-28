import type { Needed } from '../../domain/order.ts';
import type { DraftLine } from '../../domain/types.ts';
import type { OrderTexts } from './orderTexts.ts';

/** What is wrong with a product, in words: first what is missing, then what cannot be read. */
export const problemText = (line: DraftLine, fields: readonly Needed[], name: string, { problems }: OrderTexts): string => {
  const missing = fields.filter((field) => !line[field].trim());
  const unreadable = fields.filter((field) => line[field].trim());
  return problems.about(name, [
    ...(missing.length > 0 ? [problems.missing(missing)] : []),
    ...unreadable.map((field) => (field === 'quantity' ? problems.quantity(line.quantity.trim()) : problems.size(field, line[field].trim()))),
  ].join(' '));
};
