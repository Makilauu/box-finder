// The user's boxes, kept in this browser. Lists saved by version 1 still load.
import { type LengthUnit, toUnits } from '../packing/units.ts';
import { newId } from './id.ts';
import { isSide } from './measure.ts';
import { load, loadText, save, saveText } from './storage.ts';
import { plainText } from './text.ts';
import type { Box, Size } from './types.ts';

export const BOXES_KEY = 'killian_box_database';
/** Where a list that cannot be read is put aside, instead of being wiped out. */
const UNREADABLE_KEY = 'killian_box_database_unreadable';

/** The inside of a box in engine units, for the engine and the drawings. */
export const sizeOf = ({ dimensions, unit }: Pick<Box, 'dimensions' | 'unit'>): Size => ({
  length: toUnits(dimensions.length, unit),
  width: toUnits(dimensions.width, unit),
  height: toUnits(dimensions.height, unit),
});

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** A box as saved, checked field by field. null when it has no usable size. */
export const readBox = (raw: unknown): Box | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, name, dimensions, unit, visible, isExample, price } = raw as Record<string, unknown>;
  const { length, width, height } = (typeof dimensions === 'object' && dimensions !== null ? dimensions : {}) as Record<string, unknown>;
  if (!positive(length) || !positive(width) || !positive(height)) return null;
  const known: LengthUnit = unit === 'cm' || unit === 'mm' ? unit : 'in'; // version 1 left the unit out for inches
  // Only what cannot be counted, such as 1e300. A slip of the unit stays in the list: it is for the person to correct.
  if (![length, width, height].every((side) => Number.isSafeInteger(toUnits(side, known)) && toUnits(side, known) > 0)) return null;
  return {
    id: typeof id === 'string' && id ? id : newId(),
    name: plainText(name, 80), // as in the offers: a sent offer finds its boxes again by their name
    dimensions: { length, width, height },
    unit: known,
    visible: visible !== false,
    ...(isExample === true ? { isExample: true } : {}),
    ...(typeof price === 'number' && Number.isFinite(price) && price >= 0 ? { price } : {}),
  };
};

/** A list as saved. What has no usable size is left out. Two boxes never share an id, even in a file put together by hand: deleting one would take the other away. */
export const readBoxes = (saved: readonly unknown[]): Box[] => {
  const ids = new Set<string>();
  return saved.map(readBox).filter((box): box is Box => box !== null).map((box) => {
    const own = ids.has(box.id) ? { ...box, id: newId() } : box;
    ids.add(own.id);
    return own;
  });
};

const EXAMPLES: readonly [name: string, length: number, width: number, height: number, price: number][] = [
  ['C-4330', 40, 30, 30, 1.6],
  ['C-4430', 40, 40, 30, 2.1],
  ['C-6440', 60, 40, 40, 3.9],
  ['C-6540', 60, 50, 40, 4.6],
  ['C-8640', 80, 60, 40, 6.2],
];

/** Given on the first visit, so that the app can be tried at once. Round sizes in both systems. */
export const exampleBoxes = (unit: LengthUnit): Box[] =>
  EXAMPLES.map(([name, length, width, height, price]) => {
    const scale = unit === 'in' ? 0.4 : 1;
    const dimensions = { length: length * scale, width: width * scale, height: height * scale };
    return { id: `example-${name}`, name, dimensions, unit: unit === 'in' ? 'in' : 'cm', visible: true, isExample: true, price };
  });

/** The examples of today, as opposed to the two of version 1. They may have been changed: a price, a switch. */
const isCurrentExample = (box: Box): boolean => box.isExample === true && box.id.startsWith('example-');

/** The saved list, or the examples as long as the user has made none. */
export const loadBoxes = (unit: LengthUnit): Box[] => {
  const saved = load(BOXES_KEY);
  if (!Array.isArray(saved)) {
    const text = loadText(BOXES_KEY);
    if (text) saveText(UNREADABLE_KEY, text);
    return exampleBoxes(unit);
  }
  if (saved.length === 0) return []; // emptied on purpose: the screen offers to bring the examples back
  const boxes = readBoxes(saved);
  const own = boxes.filter((box) => !box.isExample);
  if (own.length > 0) return own;
  const examples = boxes.filter(isCurrentExample);
  return examples.length > 0 ? examples : exampleBoxes(unit);
};

/** false when the browser refused to save. */
export const saveBoxes = (boxes: readonly Box[]): boolean => save(BOXES_KEY, boxes);

/** The boxes a search may propose. An impossible size, a slip of the unit, stays in the list to be corrected: no client could open an offer with it. */
export const boxesInUse = (boxes: readonly Box[]): Box[] => boxes.filter((box) => box.visible && Object.values(sizeOf(box)).every(isSide));

/** Adds boxes of the user's own: the examples step aside. A box with the same id is replaced. */
export const addBoxes = (boxes: readonly Box[], added: readonly Box[]): Box[] => {
  const kept = boxes.filter((box) => !box.isExample);
  const news = added.filter((box) => !kept.some((old) => old.id === box.id));
  const last = new Map(added.map((box) => [box.id, box]));
  return kept.map((box) => last.get(box.id) ?? box).concat(news);
};
