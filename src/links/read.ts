// Safe reading of what a link contains. Anyone can write a link: every value
// is checked and bounded here before the app uses it.
import { type LengthUnit, toUnits, fromUnits } from '../packing/units.ts';
import { isSide } from '../domain/measure.ts';
import { MAX_PRODUCTS } from '../domain/order.ts';
import { plainText } from '../domain/text.ts';
import type { Order, OrderProduct, Size } from '../domain/types.ts';

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const number = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;

export const count = (value: unknown, max: number): number | null => {
  const n = number(value, 1, max);
  return n !== null && Number.isInteger(n) ? n : null;
};

export const oneOf = <T extends string>(value: unknown, known: readonly T[]): T | null => known.find((item) => item === value) ?? null;

const DAY = 86_400_000;
/** ISO days travel as a number of days: five digits instead of ten characters. */
export const writeDay = (day: string): number => (day ? Math.round(Date.parse(`${day}T00:00:00Z`) / DAY) || 0 : 0);
export const readDay = (value: unknown): string => {
  const days = number(value, 1, 100_000);
  return days === null ? '' : new Date(Math.floor(days) * DAY).toISOString().slice(0, 10);
};

/** A length in `unit`, exactly as many decimals as it takes: 30, 12.5, 15.001. */
export const writeLength = (units: number, unit: LengthUnit): number => Number(fromUnits(units, unit).toFixed(6));
const readLength = (value: unknown, unit: LengthUnit): number | null => {
  const n = number(value, 0, 1e6);
  const units = n === null ? 0 : toUnits(n, unit);
  return isSide(units) ? units : null;
};

export const writeSize = ({ length, width, height }: Size, unit: LengthUnit): number[] =>
  [length, width, height].map((side) => writeLength(side, unit));

export const readSize = (values: readonly unknown[], unit: LengthUnit): Size | null => {
  const [length, width, height] = values.slice(0, 3).map((value) => readLength(value, unit));
  return length && width && height ? { length, width, height } : null;
};

export const readGap = (value: unknown, unit: LengthUnit): number => toUnits(number(value, 0, 1e4) ?? 0, unit);

/** [shipments, [name, length, width, height, quantity, upright], …] */
export const writeOrder = ({ products, shipments }: Order, unit: LengthUnit): unknown[] =>
  [shipments, ...products.map((p) => [p.name, ...writeSize(p, unit), p.quantity, p.upright ? 1 : 0])];

export const readOrder = (value: unknown, unit: LengthUnit): Order | null => {
  const [shipments, ...lines] = list(value);
  if (lines.length === 0 || lines.length > MAX_PRODUCTS) return null;
  const products = lines.map((line): OrderProduct | null => {
    const [name, length, width, height, quantity, upright] = list(line);
    const size = readSize([length, width, height], unit);
    const items = count(quantity, 1_000_000);
    return size && items ? { ...size, name: plainText(name, 80), quantity: items, upright: upright === 1 } : null;
  });
  // One product that cannot be read makes the whole offer wrong: better nothing than half of it.
  return products.every((p): p is OrderProduct => p !== null) ? { products, shipments: count(shipments, 1_000_000) ?? 1 } : null;
};
