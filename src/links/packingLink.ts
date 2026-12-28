// "How to pack this box", for the QR code of the label and of the box screen.
import { plainText } from '../domain/text.ts';
import { type Language, type LengthUnit, type Order, type Size, UNITS } from '../domain/types.ts';
import { seal } from './envelope.ts';
import { list, oneOf, readGap, readOrder, readSize, writeLength, writeOrder, writeSize } from './read.ts';

export interface PackingSheet {
  language: Language;
  unit: LengthUnit;
  /** Name or reference of the box, may be empty. */
  boxName: string;
  size: Size;
  margin: number;
  order: Order;
}

export const packingLink = ({ language, unit, boxName, size, margin, order }: PackingSheet): string =>
  seal('p', [language, unit, boxName, ...writeSize(size, unit), writeLength(margin, unit), writeOrder(order, unit)]);

export const readPackingSheet = (content: unknown): PackingSheet | null => {
  const [language, unitName, boxName, length, width, height, margin, products] = list(content);
  const unit = oneOf(unitName, UNITS);
  if (!unit) return null;
  const size = readSize([length, width, height], unit);
  const order = readOrder(products, unit);
  if (!size || !order) return null;
  return { language: language === 'fr' ? 'fr' : 'en', unit, boxName: plainText(boxName, 80), size, margin: readGap(margin, unit), order };
};
