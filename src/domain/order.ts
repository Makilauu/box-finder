// The order being typed: what is on the screen, kept as text, and the checked
// order the engine works with.
import { formatLength, litres } from '../i18n/format.ts';
import type { OrderLine } from '../packing/types.ts';
import { fromUnits, type LengthUnit } from '../packing/units.ts';
import { newId } from './id.ts';
import { isSide, parseCount, parseLength } from './measure.ts';
import { readVersion1Draft, VERSION_1_ORDER_KEY } from './orderV1.ts';
import { load, save } from './storage.ts';
import { type DraftLine, type Language, type Order, type OrderDraft, type OrderProduct, type Side, SIDES, type TypedSize, UNITS } from './types.ts';

const KEY = 'killian_order';

export const emptyLine = (): DraftLine => ({ id: newId(), name: '', length: '', width: '', height: '', quantity: '', upright: false });

export const emptyDraft = (unit: LengthUnit): OrderDraft => ({ unit, shipments: '1', lines: [emptyLine()] });

const line = (name: string, length: number, width: number, height: number, quantity: number): DraftLine => ({
  id: newId(), name, length: String(length), width: String(width), height: String(height), quantity: String(quantity), upright: false,
});

const EXAMPLE_NAMES: Record<Language, readonly [string, string, string, string]> = {
  en: ['Valve body', 'Filter cartridge', 'Hose kit', 'Seal kit'],
  fr: ['Corps de vanne', 'Cartouche', 'Kit de flexibles', 'Kit de joints'],
};

/** The order of the first visit: it fills one 60×40×40 box to 94%. Round sizes in both systems. */
export const exampleDraft = (unit: LengthUnit): OrderDraft => {
  const scale = unit === 'in' ? 0.4 : 1;
  const [valve, filter, hose, seal] = EXAMPLE_NAMES.en;
  const product = (name: string, length: number, width: number, height: number, quantity: number) =>
    line(name, length * scale, width * scale, height * scale, quantity);
  return {
    unit: unit === 'in' ? 'in' : 'cm',
    shipments: '1',
    isExample: true,
    lines: [
      product(valve, 30, 20, 20, 4),
      product(filter, 20, 20, 10, 6),
      product(hose, 40, 10, 10, 3),
      product(seal, 15, 10, 10, 4),
    ],
  };
};

/** The example speaks the language of the app, until someone changes it: then it is their own order. */
export const translateExample = (draft: OrderDraft, language: Language): OrderDraft =>
  (draft.isExample ? { ...draft, lines: draft.lines.map((l, i) => ({ ...l, name: EXAMPLE_NAMES[language][i] ?? l.name })) } : draft);

/** What a line must say before it can be packed. The name is free. */
export const NEEDED = [...SIDES, 'quantity'] as const;
export type Needed = (typeof NEEDED)[number];

export interface Problem {
  /** Id of the line, or null for the order as a whole. */
  line: string | null;
  field: Needed | 'shipments' | 'lines';
}

export const isBlank = (l: DraftLine): boolean => ![l.name, l.length, l.width, l.height, l.quantity].some((text) => text.trim());

/** The text typed, as long as the field shows it converted to another unit. */
export const typedSize = (l: DraftLine, side: Side): TypedSize | undefined => {
  const typed = l.typed?.[side];
  return typed?.shown === l[side] ? typed : undefined;
};

/** A field as a number, null when it is missing or not clear. A size shown in another unit keeps its exact value. */
const read = (l: DraftLine, field: Needed, unit: LengthUnit): number | null => {
  if (field === 'quantity') return parseCount(l.quantity);
  const typed = typedSize(l, field);
  return typed ? parseLength(typed.text, typed.unit) : parseLength(l[field], unit);
};

const productOf = (l: DraftLine, unit: LengthUnit): OrderProduct | null => {
  const [length, width, height, quantity] = NEEDED.map((field) => read(l, field, unit));
  if (length === null || width === null || height === null || quantity === null) return null;
  return { name: l.name.trim(), length, width, height, quantity, upright: l.upright };
};

/** The order ready for the engine, or the list of what is wrong, from top to bottom. Blank lines are skipped. */
export const checkDraft = (draft: OrderDraft): { order: Order; problems: [] } | { order: null; problems: Problem[] } => {
  const problems: Problem[] = [];
  const products: OrderProduct[] = [];
  const filled = draft.lines.filter((l) => !isBlank(l));
  if (filled.length === 0) problems.push({ line: null, field: 'lines' });
  for (const l of filled) {
    const product = productOf(l, draft.unit);
    if (product) products.push(product);
    else NEEDED.filter((field) => read(l, field, draft.unit) === null).forEach((field) => problems.push({ line: l.id, field }));
  }
  const shipments = parseCount(draft.shipments.trim() || '1');
  if (shipments === null) problems.push({ line: null, field: 'shipments' });
  return problems.length > 0 || shipments === null ? { order: null, problems } : { order: { products, shipments }, problems: [] };
};

/** The same products, called and packed the same way, sent as many times. */
export const sameOrder = (a: Order, b: Order): boolean =>
  a.shipments === b.shipments && a.products.length === b.products.length &&
  a.products.every((product, i) => (['name', 'quantity', 'upright', ...SIDES] as const).every((field) => product[field] === b.products[i][field]));

/** Position of each line among the products, as in the result: blank lines do not count. */
export const positionsOf = (lines: readonly DraftLine[]): number[] => {
  let next = 0;
  return lines.map((l) => (isBlank(l) ? next : next++));
};

/** A complete line. Its position, so its pattern, does not change when the lines above are completed. */
export interface ReadyProduct extends OrderProduct {
  position: number;
}

/** What can already be counted and drawn while the rest is being typed. */
export const readyProducts = ({ lines, unit }: OrderDraft): ReadyProduct[] => {
  const positions = positionsOf(lines);
  return lines.flatMap((l, i) => {
    const product = productOf(l, unit);
    return product ? [{ ...product, position: positions[i] }] : [];
  });
};

/** For ONE shipment. */
export const totalsOf = (products: readonly OrderProduct[]): { products: number; items: number; litres: number } => ({
  products: products.length,
  items: products.reduce((sum, { quantity }) => sum + quantity, 0),
  litres: products.reduce((sum, product) => sum + product.quantity * litres(product), 0),
});

/** The order as the engine wants it: which sides of each product may point upwards. */
export const orderLines = ({ products }: Pick<Order, 'products'>): OrderLine[] =>
  products.map(({ length, width, height, quantity, upright }) => ({
    length, width, height, quantity, vertical: upright ? ['height'] : ['height', 'width', 'length'],
  }));

/** The same line in another unit. The text typed stays the reference: going back gives it back, not a rounded copy. */
export const convertLine = (l: DraftLine, from: LengthUnit, to: LengthUnit, language: Language): DraftLine => {
  const { typed: _, ...next } = l;
  const typed: DraftLine['typed'] = {};
  for (const side of SIDES) {
    const units = read(l, side, from);
    if (units === null) continue; // not a clear size: stays as it is
    const { text, unit } = typedSize(l, side) ?? { text: l[side], unit: from };
    next[side] = unit === to ? text : formatLength(units, to, language);
    if (unit !== to) typed[side] = { text, unit, shown: next[side] };
  }
  return Object.keys(typed).length > 0 ? { ...next, typed } : next;
};

/** The same order in another unit: same products, same answer. */
export const convertDraft = (draft: OrderDraft, unit: LengthUnit, language: Language): OrderDraft =>
  unit === draft.unit ? draft : { ...draft, unit, lines: draft.lines.map((l) => convertLine(l, draft.unit, unit, language)) };

/** All its decimals. With three of them, one could read thousandths as thousands: a zero settles it. */
const exactly = (units: number, unit: LengthUnit): string => String(Number(fromUnits(units, unit).toFixed(6))).replace(/\.\d{3}$/, '$&0');

/** An order that was sent, back as a draft in the unit it was typed in. */
export const draftOf = ({ products, shipments }: Order, unit: LengthUnit, margin: number): OrderDraft => ({
  unit, margin, shipments: String(shipments),
  lines: products.map(({ name, length, width, height, quantity, upright }) => ({
    id: newId(), name, length: exactly(length, unit), width: exactly(width, unit), height: exactly(height, unit), quantity: String(quantity), upright,
  })),
});

/** The most products in an order: what a link can carry, and more than one box ever holds. */
export const MAX_PRODUCTS = 100;

/** What a field may hold. The inputs stop there too: nothing is cut later, when the order is read again. */
export const MAX_NAME = 80;
export const MAX_TEXT = 40;

const text = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.slice(0, max) : typeof value === 'number' ? String(value) : '';

const unitOf = (value: unknown): LengthUnit | undefined => UNITS.find((unit) => unit === value);

const readTyped = (raw: unknown): Pick<DraftLine, 'typed'> => {
  if (typeof raw !== 'object' || raw === null) return {};
  const typed: DraftLine['typed'] = {};
  for (const side of SIDES) {
    const size = (raw as Record<string, unknown>)[side];
    if (typeof size !== 'object' || size === null) continue;
    const { text: written, unit, shown } = size as Record<string, unknown>;
    const known = unitOf(unit);
    if (known && typeof written === 'string' && typeof shown === 'string') typed[side] = { text: written, unit: known, shown };
  }
  return Object.keys(typed).length > 0 ? { typed } : {};
};

const readLine = (raw: unknown): DraftLine | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const l = raw as Record<string, unknown>;
  return {
    id: text(l.id) || newId(), name: text(l.name, MAX_NAME), length: text(l.length), width: text(l.width), height: text(l.height),
    quantity: text(l.quantity), upright: l.upright === true, ...readTyped(l.typed),
  };
};

/** An order saved as it was typed, checked field by field. */
export const readDraft = (raw: unknown): OrderDraft | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { unit, shipments, lines, margin, isExample } = raw as Record<string, unknown>;
  const known = unitOf(unit);
  if (!Array.isArray(lines) || !known) return null;
  const kept = lines.slice(0, MAX_PRODUCTS).map(readLine).filter((l): l is DraftLine => l !== null);
  if (kept.length === 0) return null;
  return {
    unit: known, shipments: text(shipments) || '1', lines: kept,
    ...(margin === 0 || (Number.isInteger(margin) && isSide(margin as number)) ? { margin: margin as number } : {}),
    ...(isExample === true ? { isExample: true } : {}),
  };
};

/** Each tab keeps its own order (two clients in two tabs never mix); a new tab starts from the last one saved. */
export const loadDraft = (unit: LengthUnit): OrderDraft =>
  readDraft(load(KEY, 'session')) ?? readDraft(load(KEY)) ?? readVersion1Draft(load(VERSION_1_ORDER_KEY)) ?? exampleDraft(unit);

export const saveDraft = (draft: OrderDraft): boolean => {
  save(KEY, draft, 'session');
  return save(KEY, draft);
};
