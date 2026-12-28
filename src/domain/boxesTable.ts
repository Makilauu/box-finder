// A list of boxes as a table: read from a CSV file or from cells copied in a
// spreadsheet, and written back as a CSV file. Reading changes nothing by
// itself: it says what each line would do, and why some are refused.
import Papa from 'papaparse';
import { readPrice } from '../offer/money.ts';
import { fromUnits, type LengthUnit } from '../packing/units.ts';
import { sizeOf } from './boxes.ts';
import { type Column, columnsOf, currencyIn, joinHeadings, moneyInTitle, namesSizes, readHeading } from './headings.ts';
import { newId } from './id.ts';
import { parseLength, parseUnit, splitSizes } from './measure.ts';
import { plainText } from './text.ts';
import { type Box, type Currency, SIDES, type Vat } from './types.ts';

type Refusal =
  | { why: 'size'; column: 'length' | 'width' | 'height'; cell: string }
  | { why: 'unit'; cell: string }
  /** More values than columns: decimal commas in a file that separates its columns with commas. */
  | { why: 'tooMany' }
  | { why: 'twice'; line: number };

export type ReadLine =
  | { line: number; state: 'new' | 'replaces'; box: Box; /** The price could not be read: the box comes without it. */ badPrice?: string }
  | { line: number; state: 'refused'; name: string; refusal: Refusal };

type Reading =
  | {
    state: 'ok';
    lines: ReadLine[];
    /** No unit in the file: this one was assumed, ask before going on. */
    assumedUnit: LengthUnit | null;
    /** Columns that hold something, and that are not read. */
    unused: { heading: string; position: number }[];
    /** What the file says of its prices. */
    currency: Currency | null;
    vat: Vat | null;
    /** Some lines were left out: a list holds MOST_LINES at most. */
    cut: boolean;
  }
  | { state: 'empty' }
  /** The columns for the sizes were not found. */
  | { state: 'noColumns' }
  /** An Excel file, a picture… not a text. */
  | { state: 'notText' };

export const MOST_LINES = 5000;
const OFF = new Set(['false', '0', 'faux', 'no', 'non', 'off']);

/** Spreadsheets run a cell that starts with one of these. Written with an apostrophe in front, taken off when read. */
const RISKY = /^[=+\-@\t\r]/;
const guard = (text: string): string => (RISKY.test(text) ? `'${text}` : text);
const unguard = (text: string): string => (/^'[=+\-@\t\r]/.test(text) ? text.slice(1) : text);

/** Boxes given with the app, in this version and in the first one: a file made from them must not turn them into real ones. */
const isExample = (id: string, name: string, box: Box): boolean =>
  id.startsWith('example-') || (id === 'example_box_id_1' && name === 'Example Box Name') ||
  (box.unit === 'cm' && ((name === 'Petit carton' && box.dimensions.length === 20 && box.dimensions.width === 15) ||
    (name === 'Grand carton' && box.dimensions.length === 40 && box.dimensions.width === 30)));

/** Longer cells hold nothing we read, and would slow everything down. */
const LONGEST_CELL = 200;

const cellsOf = (text: string, delimiter: string): string[][] =>
  Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false }).data.map((row) => row.map((cell) => cell.trim().slice(0, LONGEST_CELL)));

/** Without headings: "60×40×40", or three numbers in a row, with a name before or after. */
const guessColumns = (row: readonly string[]): (Column | null)[] | null => {
  const size = row.findIndex((cell) => splitSizes(cell) !== null);
  if (size >= 0) return row.map((_, i) => (i === size ? 'size' : i === (size === 0 ? 1 : 0) ? 'name' : null));
  const first = row.findIndex((_, i) => i + 2 < row.length && [0, 1, 2].every((k) => parseLength(row[i + k], 'cm') !== null));
  if (first < 0) return null;
  // Four numbers from the first cell on: an article number in front, or a price behind? Nobody can tell.
  if (first === 0 && parseLength(row[3] ?? '', 'cm') !== null) return null;
  const named = row.findIndex((cell, i) => (i < first || i > first + 2) && cell !== '' && parseUnit(cell) === null && parseLength(cell, 'cm') === null);
  return row.map((cell, i): Column | null => {
    if (i >= first && i <= first + 2) return (['length', 'width', 'height'] as const)[i - first];
    if (i === named) return 'name';
    return i > first && parseUnit(cell) ? 'unit' : null;
  });
};

interface Table {
  rows: string[][];
  columns: (Column | null)[];
  headings: string[];
  /** What a heading says of them, such as "Length (mm)" or "Prix HT en CHF". */
  unit: LengthUnit | null;
  currency: Currency | null;
  vat: Vat | null;
  /** All that is written above the line of the headings. */
  title: string;
  /** First row of boxes. */
  from: number;
}

const HEADINGS_WITHIN = 5; // some files have a title or two above the headings

const hasSides = (columns: readonly (Column | null)[]): boolean => SIDES.every((side) => columns.includes(side));
/** Where the unit of the sizes is written. That of a thickness, or of the outside, is not theirs. */
const WITH_UNIT = new Set<Column | null>([...SIDES, 'size', 'unit']);

/**
 * The first line that names the sizes, if there is one. "Dimensions (mm)" makes
 * one heading with the line of "Length, Width, Height", right below or further
 * down: whether they are inside or outside sizes is only written there.
 */
const readHeadings = (rows: string[][]): Table | null => {
  const start = rows.findIndex((row) => row.some(Boolean));
  const end = Math.min(rows.length, start + HEADINGS_WITHIN);
  for (let at = start; at >= 0 && at < end; at++) {
    const sides = rows.findIndex((row, i) => i > at && i < end && hasSides(columnsOf(row.map(readHeading))));
    const onTwoLines = sides > 0 && rows[at].some(namesSizes);
    const last = onTwoLines ? sides : at;
    const headings = onTwoLines ? joinHeadings(rows[at], rows[sides]) : rows[at];
    const read = headings.map(readHeading);
    const columns = columnsOf(read);
    if (!columns.includes('size') && !hasSides(columns)) {
      if (onTwoLines) return null; // outside sizes only: the line of the sides alone would pass them off as inside ones
      continue;
    }
    const price = read[columns.indexOf('price')];
    const unit = read.find((heading, i) => heading.unit && WITH_UNIT.has(columns[i]))?.unit ?? null;
    return {
      rows, columns, headings, unit, currency: price?.currency ?? null, vat: price?.vat ?? null,
      title: rows.slice(start, last).flat().join(' '), from: last + 1,
    };
  }
  return null;
};

/** Cuts the text with each separator in turn, and keeps the way that makes sense of the most columns. */
const findTable = (text: string): Table | null => {
  const ways = ['\t', ';', ',', '|'].map((delimiter) => cellsOf(text, delimiter));
  const known = ({ columns }: Table) => columns.filter(Boolean).length;
  const best = ways.map(readHeadings).reduce((a, b) => (b && (!a || known(b) > known(a)) ? b : a));
  if (best) return best;
  for (const rows of ways) {
    const start = rows.findIndex((row) => row.some(Boolean));
    const columns = start < 0 ? null : guessColumns(rows[start]);
    if (columns) return { rows, columns, headings: [], unit: null, currency: null, vat: null, title: '', from: start };
  }
  return null;
};

export const readTable = (text: string, existing: readonly Box[], chosenUnit: LengthUnit, askedUnit = false): Reading => {
  if (text.startsWith('PK') || text.includes('\u0000')) return { state: 'notText' };
  const clean = text.replace(/^\uFEFF/, '').replace(/^\s*sep=.\s*\r?\n/i, '');
  if (!clean.trim()) return { state: 'empty' };
  const table = findTable(clean);
  if (!table) return { state: 'noColumns' };
  const { rows, columns, headings, from, unit: headingUnit } = table;
  const has = (column: Column) => columns.includes(column);
  let { currency } = table;

  let assumed = false;
  const lines: ReadLine[] = [];
  const mine = existing.filter((box) => !box.isExample);
  const seen = new Map<string, number>();
  let cut = false;
  for (let i = from; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some(Boolean)) continue;
    cut = lines.length === MOST_LINES;
    if (cut) break;
    const cell = (column: Column): string => row[columns.indexOf(column)] ?? '';
    const name = plainText(unguard(cell('name')), 80);
    const line = i + 1;
    const refuse = (refusal: Refusal) => lines.push({ line, state: 'refused', name: name || row.filter(Boolean).slice(0, 4).join(' '), refusal });
    if (row.slice(columns.length).some(Boolean)) {
      refuse({ why: 'tooMany' });
      continue;
    }
    const unitCell = cell('unit');
    const written = unitCell ? parseUnit(unitCell) : headingUnit;
    if (unitCell && !written) {
      refuse({ why: 'unit', cell: unitCell });
      continue;
    }
    const sizes = hasSides(columns) ? SIDES.map(cell) : splitSizes(cell('size'));
    const inCells = parseUnit(/[^\d\s.,/]+$/u.exec(sizes?.[2] ?? '')?.[0] ?? ''); // "400 mm"
    const unit = written ?? inCells ?? chosenUnit;
    const units = (sizes ?? ['', '', '']).map((typed) => parseLength(typed, unit));
    const wrong = units.indexOf(null);
    if (wrong >= 0) {
      refuse({ why: 'size', column: (['length', 'width', 'height'] as const)[wrong], cell: sizes ? sizes[wrong] : cell('size') });
      continue;
    }
    if (!written && !inCells) assumed = true;
    const [length, width, height] = units.map((side) => Number(fromUnits(side as number, unit).toFixed(5)));
    const id = unguard(cell('id')).slice(0, 80);
    const box: Box = { id: id || newId(), name, dimensions: { length, width, height }, unit, visible: !OFF.has(cell('visible').toLowerCase()) };
    if (isExample(id, name, box)) continue;
    const size = Object.values(sizeOf(box)).join();
    const known = mine.find((old) => (id ? old.id === id : old.name.trim() === name && Object.values(sizeOf(old)).join() === size));
    const typed = readPrice(cell('price'));
    let price = typed;
    if (typed.state !== 'empty') {
      const money = currencyIn(cell('price')) ?? currencyIn(cell('currency'));
      currency ??= money;
      // One list, one currency: a price in another one is not a price. Nor is 0.00, which is how software writes that there is none.
      const otherMoney = money ? money !== currency : cell('currency') !== '';
      if (otherMoney || (typed.state === 'ok' && typed.price === 0)) price = { state: 'wrong' };
    }
    if (price.state === 'ok') box.price = price.price;
    if (known) {
      // What the file does not say stays as it was.
      box.id = known.id;
      if (!has('name')) box.name = known.name;
      if (!has('visible')) box.visible = known.visible;
      if (known.price !== undefined && (!has('price') || price.state === 'wrong')) box.price = known.price;
    }
    // The last line wins, as in version 1.
    const key = id ? `id ${id}` : `${name} ${size}`;
    const before = seen.get(key);
    if (before !== undefined) {
      const index = lines.findIndex((other) => other.line === before);
      lines[index] = { line: before, state: 'refused', name, refusal: { why: 'twice', line } };
    }
    seen.set(key, line);
    lines.push({ line, state: known ? 'replaces' : 'new', box, ...(price.state === 'wrong' ? { badPrice: `${cell('price')} ${cell('currency')}`.trim() } : {}) });
  }
  if (lines.length === 0) return { state: 'empty' };
  const unused = columns.flatMap((column, i) =>
    (column === null && rows.slice(from).some((row) => row[i]) ? [{ heading: headings[i] ?? '', position: i + 1 }] : []));
  const title = has('price') ? moneyInTitle(table.title) : null;
  return {
    state: 'ok', lines, assumedUnit: assumed && !askedUnit ? chosenUnit : null, unused, cut,
    currency: currency ?? title?.currency ?? null, vat: table.vat ?? title?.vat ?? null,
  };
};

/** Boxes a reading would add or replace. */
export const boxesOf = (lines: readonly ReadLine[]): Box[] => lines.flatMap((line) => (line.state === 'refused' ? [] : [line.box]));

/** Boxes of the user's own whose price a reading leaves as it is: not in the file, refused, or with a price that cannot be read. */
export const oldPrices = (boxes: readonly Box[], lines: readonly ReadLine[]): Box[] => {
  const read = new Set(lines.flatMap((line) => (line.state === 'refused' || line.badPrice ? [] : [line.box.id])));
  return boxes.filter((box) => !box.isExample && box.price !== undefined && !read.has(box.id));
};

/** Spreadsheets expect a comma or a semicolon between the cells depending on the country: the browser knows which. */
const habits = (locale: string): { separator: string; decimal: string } => {
  const decimal = new Intl.NumberFormat(locale).format(1.5).includes(',') ? ',' : '.';
  return { separator: /^(en|zh|ja|ko|th|hi|he)\b/i.test(locale) ? ',' : ';', decimal };
};

/** The user's own boxes as a CSV file. The examples stay out: a list started from them would end up offered to clients. */
export const writeTable = (boxes: readonly Box[], locale: string, { currency, vat }: { currency: Currency; vat: Vat }): string => {
  const { separator, decimal } = habits(locale);
  const number = (value: number) => (separator === ';' ? String(value).replace('.', decimal) : String(value));
  const rows = boxes.filter((box) => !box.isExample).map((box) => ({
    id: guard(box.id), name: guard(box.name), length: number(box.dimensions.length), width: number(box.dimensions.width),
    height: number(box.dimensions.height), unit: box.unit, visible: String(box.visible), price: box.price === undefined ? '' : number(box.price),
  }));
  const columns = ['id', 'name', 'length', 'width', 'height', 'unit', 'visible', 'price'];
  const headings = columns.map((column) => (column === 'price' ? `price (${currency}, ${vat === 'included' ? 'incl.' : 'excl.'} VAT)` : column));
  // The mark at the start tells Excel that accents are written in UTF-8.
  return `\uFEFF${Papa.unparse({ fields: headings, data: rows.map((row) => columns.map((column) => row[column as keyof typeof row])) }, { delimiter: separator, quotes: true })}\r\n`;
};
