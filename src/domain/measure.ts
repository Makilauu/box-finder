// Reads sizes and quantities the way people type or paste them. Whatever is
// not clear is refused (null), never guessed: a wrong size gives a wrong box.
import { type LengthUnit, toUnits } from '../packing/units.ts';

const UNIT_WORDS: Record<string, LengthUnit> = {
  cm: 'cm', cms: 'cm', centimetre: 'cm', centimetres: 'cm', centimeter: 'cm', centimeters: 'cm', centimètre: 'cm', centimètres: 'cm',
  mm: 'mm', mms: 'mm', millimetre: 'mm', millimetres: 'mm', millimeter: 'mm', millimeters: 'mm', millimètre: 'mm', millimètres: 'mm',
  in: 'in', inch: 'in', inches: 'in', '"': 'in', '”': 'in', '″': 'in', po: 'in', pouce: 'in', pouces: 'in',
};

/** The unit a word stands for: "mm", "Pouces", "cm."… null when it is not one we know. */
export const parseUnit = (text: string): LengthUnit | null =>
  UNIT_WORDS[text.trim().toLowerCase().replace(/\.$/, '')] ?? null;

/** "12,5" "12.5" "1 200" "3 15/16" → a number. null for anything else, such as "1,234.5" or "30 x 20". */
export const parseNumber = (text: string): number | null => {
  const clean = text.trim().replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/['’](?=\d{3}(\D|$))/g, ' ');
  const fraction = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(clean);
  if (fraction) {
    const [, whole = '0', top, bottom] = fraction;
    return Number(bottom) > 0 ? Number(whole) + Number(top) / Number(bottom) : null;
  }
  const grouped = /^\d{1,3}( \d{3})+([.,]\d+)?$/.test(clean);
  const plain = grouped ? clean.replaceAll(' ', '') : clean;
  return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(plain) ? Number(plain.replace(',', '.')) : null;
};

/** From a tenth of a millimetre to a hundred metres. Beyond, it is a mistake, and the calculation would never end. */
const SHORTEST = toUnits(0.1, 'mm');
const LONGEST = toUnits(10_000, 'cm');
/** Can this be the side of a product or of a box? In engine units, whoever wrote it: a person, a file or a link. */
export const isSide = (units: number): boolean => units >= SHORTEST && units <= LONGEST;

/** A typed length in engine units. A unit written in the field wins: "300 mm" in a cm field is 30 cm. */
export const parseLength = (text: string, unit: LengthUnit): number | null => {
  const [, number, word] = /^(.*?\d[.,]?)\s*([^\d\s.,/]*\.?)\s*$/u.exec(text.trim()) ?? [];
  if (number === undefined) return null;
  const written = word ? parseUnit(word) : unit;
  // Nobody measures thousandths of a millimetre: "1,200" or "1.200" may well be 1200.
  if (written === 'mm' && /^[1-9]\d{0,2}[.,]\d{3}$/.test(number)) return null;
  const value = parseNumber(number);
  if (written === null || value === null) return null;
  const units = toUnits(value, written);
  return isSide(units) ? units : null;
};

/** A gap may be zero, and an empty field means zero. */
export const parseGap = (text: string, unit: LengthUnit): number | null =>
  /^\s*(0+([.,]0*)?)?\s*$/.test(text) ? 0 : parseLength(text, unit);

const MAX_COUNT = 1_000_000;

/** A quantity: a whole number from 1 to a million. A comma can only separate thousands here: "1,000" is not one. */
export const parseCount = (text: string): number | null => {
  const digits = text.trim().replace(/(\d)[\s.,'’](?=\d{3}(\D|$))/g, '$1');
  const value = /^\d+$/.test(digits) ? Number(digits) : 0;
  return value >= 1 && value <= MAX_COUNT ? value : null;
};

/**
 * "30 x 20 x 10", "30×20×10 cm" → the three sizes as text, to fill three fields at once.
 * With the unit of these fields, only another unit is written in them.
 */
export const splitSizes = (text: string, fields?: LengthUnit): [string, string, string] | null => {
  const parts = text.trim().split(/\s*[x×*]\s*/i);
  if (parts.length !== 3) return null;
  const word = /[^\d\s.,/]+\.?$/u.exec(parts[2])?.[0] ?? '';
  const known = fields !== undefined && parseUnit(word) === fields;
  const sizes = parts.map((part) => {
    if (known) return part.endsWith(word) ? part.slice(0, -word.length).trim() : part;
    return word && /\d$/.test(part) ? `${part} ${word}` : part;
  });
  return sizes.every((size) => parseLength(size, fields ?? 'cm') !== null) ? (sizes as [string, string, string]) : null;
};
