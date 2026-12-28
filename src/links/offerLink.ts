// An offer, from the seller to the client.
import { plainText } from '../domain/text.ts';
import { CURRENCIES, type Currency, type Language, type LengthUnit, type Order, type Size, UNITS, type Vat } from '../domain/types.ts';
import { seal } from './envelope.ts';
import { count, list, number, oneOf, readDay, readGap, readOrder, readSize, writeDay, writeLength, writeOrder, writeSize } from './read.ts';

export interface OfferChoice extends Size {
  /** Name or reference of the box, may be empty. */
  name: string;
  /** Price of ONE box. null: price on request. */
  price: number | null;
  /** Boxes for ONE shipment, as promised by the seller. The drawing is worked out again when the offer is opened; this number never is. */
  boxes: number;
  /** Product volume over box volume (0 to 1), as promised too. */
  fill: number;
}

export interface Offer {
  /** The seller's reference. */
  reference: string;
  /** ISO days. `validUntil` is empty for an offer without an end. */
  date: string;
  validUntil: string;
  /** Language and unit the client sees first. */
  language: Language;
  unit: LengthUnit;
  company: string;
  /** Where the client's answer goes. */
  email: string;
  client: string;
  /** A free line for the client, may be empty. */
  note: string;
  currency: Currency;
  vat: Vat;
  /** Gap left at each wall, in engine units. */
  margin: number;
  order: Order;
  choices: OfferChoice[];
}

export const MAX_CHOICES = 12;

export const offerLink = (offer: Offer): string => {
  const { unit } = offer;
  return seal('o', [
    offer.reference, writeDay(offer.date), writeDay(offer.validUntil), offer.language, unit,
    offer.company, offer.email, offer.client, offer.note, offer.currency, offer.vat === 'included' ? 1 : 0, writeLength(offer.margin, unit),
    writeOrder(offer.order, unit),
    offer.choices.map((c) => [c.name, ...writeSize(c, unit), c.boxes, Number(c.fill.toFixed(4)), c.price]),
  ]);
};

export const readOffer = (content: unknown): Offer | null => {
  const [reference, date, validUntil, language, unitName, company, email, client, note, currency, vat, margin, orderData, choiceData] = list(content);
  const unit = oneOf(unitName, UNITS);
  if (!unit) return null;
  const order = readOrder(orderData, unit);
  const choices = list(choiceData).slice(0, MAX_CHOICES).map((choice): OfferChoice | null => {
    const [name, length, width, height, boxes, fill, price] = list(choice);
    const size = readSize([length, width, height], unit);
    const promised = count(boxes, 1_000_000);
    return size && promised ? { ...size, name: plainText(name, 80), boxes: promised, fill: number(fill, 0, 1) ?? 0, price: number(price, 0, 1e7) } : null;
  });
  if (!order || choices.length === 0 || !choices.every((c): c is OfferChoice => c !== null)) return null;
  return {
    reference: plainText(reference, 40),
    date: readDay(date),
    validUntil: readDay(validUntil),
    language: language === 'fr' ? 'fr' : 'en',
    unit,
    company: plainText(company, 80),
    email: plainText(email, 120),
    client: plainText(client, 80),
    note: plainText(note, 300),
    currency: oneOf(currency, CURRENCIES) ?? 'CHF',
    vat: vat === 1 ? 'included' : 'excluded',
    margin: readGap(margin, unit),
    order,
    choices,
  };
};
