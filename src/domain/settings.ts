import { CURRENCIES, type Currency, type Language, type LengthUnit, type Vat } from './types.ts';
import { BOXES_KEY, readBoxes } from './boxes.ts';
import { readVersion1Draft, VERSION_1_ORDER_KEY } from './orderV1.ts';
import { load, loadText, save, saveText } from './storage.ts';
import { fromUnits, toUnits } from '../packing/units.ts';

export interface Settings {
  language: Language;
  /** The one unit of the whole app. */
  unit: LengthUnit;
  /** The usual gap to leave at EACH wall of the box, in engine units. Products touch each other: that is on purpose. */
  margin: number;
  /** Of the prices in My boxes. An offer starts from them and may have its own. */
  currency: Currency;
  vat: Vat;
  /** What the client sees as the sender, and where answers go. */
  company: string;
  email: string;
}

// Keys of version 1, kept as they are: people find their settings again.
const UNIT_KEY = 'killian_preferred_unit';
const MARGIN_KEY = 'killian_margin_inches'; // always in inches, whatever the unit shown
export const SETTINGS_KEY = 'killian_settings';

const fieldsOf = (saved: unknown): Record<string, unknown> => (typeof saved === 'object' && saved !== null ? saved as Record<string, unknown> : {});
const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');

/** Centimetres, except where people measure in inches. */
const usualUnit = (): LengthUnit => {
  const languages = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language];
  return /-(US|LR|MM)$/i.test(languages[0] ?? '') ? 'in' : 'cm';
};

/**
 * Version 1 measured in inches, and wrote a unit down only when it was changed. What its user left says which one they
 * work in: the order they were typing, or else most of their boxes. Written down at once, even when they left nothing:
 * the boxes added from now on say nothing of version 1.
 */
const unitLeftByVersion1 = (): LengthUnit | null => {
  const left = load(VERSION_1_ORDER_KEY);
  if (left === null) return null;
  const boxes = load(BOXES_KEY);
  const own = readBoxes(Array.isArray(boxes) ? boxes : []).filter((box) => !box.isExample);
  const inInches = own.filter((box) => box.unit === 'in').length;
  const unit = readVersion1Draft(left)?.unit ?? (own.length === 0 ? usualUnit() : inInches * 2 > own.length ? 'in' : 'cm');
  saveText(UNIT_KEY, unit);
  return unit;
};

/** Settings from anywhere, checked one by one. `margin` in engine units. */
export const readSettings = (unit: unknown, margin: unknown, saved: unknown): Settings => {
  const rest = fieldsOf(saved);
  return {
    language: rest.language === 'fr' ? 'fr' : 'en',
    unit: unit === 'cm' || unit === 'mm' || unit === 'in' ? unit : usualUnit(),
    margin: typeof margin === 'number' && Number.isSafeInteger(margin) && margin > 0 ? margin : 0,
    currency: CURRENCIES.find((currency) => currency === rest.currency) ?? 'CHF',
    vat: rest.vat === 'included' ? 'included' : 'excluded',
    company: text(rest.company, 80),
    email: text(rest.email, 120),
  };
};

export const loadSettings = (): Settings =>
  readSettings(loadText(UNIT_KEY) ?? unitLeftByVersion1(), toUnits(Number.parseFloat(loadText(MARGIN_KEY) ?? ''), 'in'), load(SETTINGS_KEY));

/** Writes only what has changed: another tab may have written the rest since. false when the browser refused. */
export const saveSettings = ({ unit, margin, ...rest }: Partial<Settings>): boolean => [
  unit === undefined || saveText(UNIT_KEY, unit),
  margin === undefined || saveText(MARGIN_KEY, String(fromUnits(margin, 'in'))),
  Object.keys(rest).length === 0 || save(SETTINGS_KEY, { ...fieldsOf(load(SETTINGS_KEY)), ...rest }),
].every(Boolean);
