import type { Language, LengthUnit, Size } from '../domain/types.ts';
import { fromUnits } from '../packing/units.ts';

const LOCALE: Record<Language, string> = { en: 'en-GB', fr: 'fr-FR' };

/** After a number. */
export const UNIT_NAMES: Record<Language, Record<LengthUnit, string>> = {
  en: { cm: 'cm', mm: 'mm', in: 'in' },
  fr: { cm: 'cm', mm: 'mm', in: 'po' },
};

/** 1234.5 → "1,234.5" in English, "1 234,5" in French. */
export const formatNumber = (value: number, language: Language, digits = 2): string =>
  new Intl.NumberFormat(LOCALE[language], { maximumFractionDigits: digits }).format(value);

/** A length without its unit: no thousands separator, no useless zeros. */
export const formatLength = (units: number, unit: LengthUnit, language: Language): string =>
  new Intl.NumberFormat(LOCALE[language], {
    maximumFractionDigits: unit === 'mm' ? 1 : unit === 'cm' ? 2 : 3,
    useGrouping: false,
  }).format(fromUnits(units, unit));

/** "60×40×40", the mark written on the box. */
export const formatMark = ({ length, width, height }: Size, unit: LengthUnit, language: Language): string =>
  [length, width, height].map((side) => formatLength(side, unit, language)).join('×');

/** "60 × 40 × 40 cm", for running text. */
export const formatSize = (size: Size, unit: LengthUnit, language: Language): string =>
  `${formatMark(size, unit, language).replaceAll('×', ' × ')} ${UNIT_NAMES[language][unit]}`;

const UNITS_PER_LITRE = 1_000_000 ** 3; // a litre is a 10 cm cube, and 10 cm = 1 000 000 units

export const litres = ({ length, width, height }: Size): number => (length * width * height) / UNITS_PER_LITRE;

/** One decimal under 10 litres, none above. */
export const formatLitres = (value: number, language: Language): string =>
  formatNumber(value, language, value < 10 ? 1 : 0);

/** 0.943 → "94%" or "94 %". Never says 100 for a box that is only nearly full, nor 0 for one that is not empty. */
export const formatFill = (fill: number, language: Language): string => {
  const percent = fill >= 1 - 1e-9 ? 100 : Math.min(99, Math.max(fill > 0 ? 1 : 0, Math.round(fill * 100)));
  return language === 'fr' ? `${percent}\u00a0%` : `${percent}%`;
};

/** An ISO day (2026-12-26) written out: "26 December 2026" or "26 décembre 2026". Day and month stay on the same line. */
export const formatDay = (day: string, language: Language): string => {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return day;
  const written = new Intl.DateTimeFormat(LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, date)))
    .replace(' ', '\u00a0');
  return language === 'fr' ? written.replace(/^1(?=\D)/, '1er') : written;
};

/** Today where the user is, as an ISO day. */
export const today = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export const addDays = (day: string, count: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + count)).toISOString().slice(0, 10);
};

/** For a sentence that goes on after another: "Valid until…" → "valid until…". Never for a name. */
export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
