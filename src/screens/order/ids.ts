// Ids of the fields, to give them the focus and to attach their messages.
import type { Needed } from '../../domain/order.ts';

export const FIND_ID = 'find';
export const SHIPMENTS_ID = 'shipments';
export const GAP_ID = 'gap';
/** The order as a whole, when there is nothing in it. */
export const NOTHING_ID = 'nothing';

/** A field of a product, or the product itself. */
export const fieldId = (line: string, field: Needed | 'name' | 'product'): string => `${line}-${field}`;

export const problemId = (id: string): string => `${id}-problem`;
