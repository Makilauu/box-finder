// The order typed in version 1 of the app, found again after the update. It
// had a unit for each product; there is only one now.
import type { LengthUnit } from '../packing/units.ts';
import { newId } from './id.ts';
import { parseLength } from './measure.ts';
import type { DraftLine, OrderDraft } from './types.ts';

/** Where version 1 kept the order, from the first visit on. Only read. */
export const VERSION_1_ORDER_KEY = 'killian_product_draft';

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim().slice(0, 40) : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';

const unitOf = (item: Record<string, unknown>): LengthUnit => (item.unit === 'cm' ? 'cm' : 'in');

export const readVersion1Draft = (raw: unknown): OrderDraft | null => {
  if (!Array.isArray(raw)) return null;
  const items = raw.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null);
  const unit = items.length > 0 ? unitOf(items[0]) : 'cm';
  const lines = items.map((item): DraftLine => {
    const sizes = (typeof item.dimensions === 'object' && item.dimensions !== null ? item.dimensions : {}) as Record<string, unknown>;
    // A unit written in the field wins over the one of the order: "15 cm" stays 15 cm.
    const withUnit = (value: unknown): string => {
      const typed = text(value);
      return unitOf(item) !== unit && parseLength(typed, unitOf(item)) !== null ? `${typed} ${unitOf(item)}` : typed;
    };
    return {
      id: newId(), name: '', length: withUnit(sizes.length), width: withUnit(sizes.width), height: withUnit(sizes.height),
      quantity: text(item.quantity), upright: false,
    };
  }).filter((line) => line.length || line.width || line.height);
  return lines.length > 0 ? { unit, shipments: '1', lines } : null;
};
