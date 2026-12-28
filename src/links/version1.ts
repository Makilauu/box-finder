// Links made by version 1 of the app: /shared?shared=… They carry every
// calculated position, no product names, no sender, and a price as free text.
// Three generations are still around: compressed ("~…"), base64url, and plain
// base64 whose "+" became spaces on the way.
import { plainText } from '../domain/text.ts';
import { inflateSync, strFromU8 } from 'fflate';
import type { Size } from '../domain/types.ts';
import type { PlacedItem } from '../packing/types.ts';
import { type LengthUnit, toUnits } from '../packing/units.ts';
import { count, list, number } from './read.ts';

export interface Version1Product extends Size {
  quantity: number;
}

export interface Version1Choice {
  name: string;
  /** Very old links did not say it. */
  size: Size | null;
  boxes: number;
  /** Worked out again from the volumes: the percentage written in the link was often wrong. */
  fill: number | null;
  price: string;
  contents: { repeat: number; items: PlacedItem[] }[];
}

export interface Version1Offer {
  /** The unit most sizes were typed in. */
  unit: LengthUnit;
  products: Version1Product[];
  choices: Version1Choice[];
}

const MAX_BYTES = 8_000_000;

const bytesOf = (base64: string): Uint8Array => {
  const standard = base64.replaceAll(' ', '+').replaceAll('-', '+').replaceAll('_', '/').replace(/=+$/, '');
  return Uint8Array.from(atob(standard), (c) => c.charCodeAt(0));
};

const parse = (shared: string): unknown => {
  try {
    const packed = shared.startsWith('~');
    const bytes = packed ? inflateSync(bytesOf(shared.slice(1))) : bytesOf(shared);
    if (bytes.length > MAX_BYTES) return null;
    let json: string;
    try {
      json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      json = strFromU8(bytes, true); // the oldest ones were not UTF-8
    }
    return JSON.parse(json);
  } catch {
    return null;
  }
};

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {});
const unitOf = (value: unknown): LengthUnit => (value === 'cm' ? 'cm' : 'in');

const sizeIn = (value: unknown, unit: LengthUnit): Size | null => {
  const raw = record(value);
  const [length, width, height] = [raw.length, raw.width, raw.height].map((side) => toUnits(number(side, 0, 1e5) ?? 0, unit));
  return length > 0 && width > 0 && height > 0 ? { length, width, height } : null;
};

/** Version 1 wrote the centre of each piece, in inches from the middle of the box, with other axes. */
const placedItem = (value: unknown, box: Size, products: number): PlacedItem | null => {
  const raw = record(value);
  const size = sizeIn(raw.dimensions, 'in');
  const { x: across, y: up, z: along } = record(raw.position);
  const [x, y, z] = [along, across, up].map((center) => toUnits(number(center, -1e5, 1e5) ?? Number.NaN, 'in'));
  if (!size || Number.isNaN(x + y + z)) return null;
  return {
    product: Math.min(products - 1, Math.floor(number(raw.productIndex, 0, 1e4) ?? 0)),
    x: Math.round(x + (box.length - size.length) / 2),
    y: Math.round(y + (box.width - size.width) / 2),
    z: Math.round(z + (box.height - size.height) / 2),
    ...size,
  };
};

const contentsOf = (solution: Raw, box: Size | null, boxes: number, products: number): Version1Choice['contents'] => {
  if (!box) return [];
  const instances = list(solution.boxInstances).slice(0, 50).map((instance) => list(record(instance).productPlacements));
  const lists = instances.length > 0 ? instances : [list(solution.productPlacements)];
  const contents: Version1Choice['contents'] = [];
  let last = '';
  for (const placements of lists) {
    const items = placements.slice(0, 500).map((item) => placedItem(item, box, products)).filter((item): item is PlacedItem => item !== null);
    if (items.length === 0) continue;
    const same = JSON.stringify(items);
    const previous = contents.at(-1);
    if (previous && same === last) previous.repeat++;
    else contents.push({ repeat: 1, items });
    last = same;
  }
  // Only the first fifty boxes were written down: the missing ones are like the first.
  const written = contents.reduce((sum, { repeat }) => sum + repeat, 0);
  if (contents[0] && boxes > written) contents[0].repeat += boxes - written;
  return contents;
};

/** What a version 1 link says, or null when there is nothing to show. */
export const readVersion1Link = (shared: string): Version1Offer | null => {
  const data = record(parse(shared));
  const rawProducts = (Array.isArray(data.products) ? data.products : [data.products]).slice(0, 100).map(record);
  const products = rawProducts.flatMap((raw): Version1Product[] => {
    const size = sizeIn(raw.dimensions, unitOf(raw.unit));
    return size ? [{ ...size, quantity: count(raw.quantity, 1e9) ?? 1 }] : [];
  });
  const volume = products.reduce((sum, p) => sum + p.length * p.width * p.height * p.quantity, 0);
  const choices = list(data.solutions).slice(0, 50).flatMap((value): Version1Choice[] => {
    const raw = record(value);
    const boxes = count(raw.totalBoxesNeeded, 1e9);
    if (!boxes) return [];
    const size = sizeIn(raw.boxDimensions, unitOf(raw.boxUnit));
    const fill = size && volume / (boxes * size.length * size.width * size.height);
    return [{
      name: plainText(raw.boxName, 200),
      size,
      boxes,
      fill: fill && fill <= 1.0001 ? Math.min(1, fill) : null,
      price: typeof raw.price === 'number' ? String(raw.price) : plainText(raw.price, 100),
      contents: contentsOf(raw, size, boxes, products.length),
    }];
  });
  if (products.length === 0 || choices.length === 0) return null;
  // As version 1 showed them: the fewest boxes first, then the fullest.
  choices.sort((a, b) => a.boxes - b.boxes || (b.fill ?? 0) - (a.fill ?? 0));
  const inches = rawProducts.filter((raw) => unitOf(raw.unit) === 'in').length;
  return { unit: inches * 2 > rawProducts.length ? 'in' : 'cm', products, choices };
};
