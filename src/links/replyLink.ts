// The client's answer, on its way back to the seller at the end of the email.
import { plainText } from '../domain/text.ts';
import { CURRENCIES, type Currency, type LengthUnit, type Size, UNITS, type Vat } from '../domain/types.ts';
import { seal } from './envelope.ts';
import { count, list, number, oneOf, readDay, readSize, writeDay, writeSize } from './read.ts';

export interface Reply extends Size {
  reference: string;
  client: string;
  /** ISO day of the answer. */
  date: string;
  unit: LengthUnit;
  /** The box chosen: its name or reference, and its size above. */
  name: string;
  /** Boxes asked for. */
  boxes: number;
  currency: Currency;
  /** The price of one box as the client read it. */
  price: number | null;
  /** Of that price. */
  vat: Vat;
}

/** The most boxes an answer can ask for: a million shipments of a million boxes, the largest order there is. */
export const MOST_BOXES = 1e12;

export const replyLink = (reply: Reply): string =>
  seal('r', [
    reply.reference, reply.client, writeDay(reply.date), reply.unit, reply.name, ...writeSize(reply, reply.unit), reply.boxes, reply.currency, reply.price,
    reply.vat === 'included' ? 1 : 0,
  ]);

export const readReply = (content: unknown): Reply | null => {
  const [reference, client, date, unitName, name, length, width, height, boxes, currency, price, vat] = list(content);
  const unit = oneOf(unitName, UNITS);
  const size = unit && readSize([length, width, height], unit);
  const wanted = count(boxes, MOST_BOXES);
  if (!unit || !size || !wanted) return null;
  return {
    ...size, unit, reference: plainText(reference, 40), client: plainText(client, 80), date: readDay(date), name: plainText(name, 80),
    boxes: wanted, currency: oneOf(currency, CURRENCIES) ?? 'CHF', price: number(price, 0, 1e7),
    vat: vat === 1 ? 'included' : 'excluded',
  };
};
