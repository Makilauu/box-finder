// The words of an offer, the same on the client's page, in the PDF and in the email.
import { common } from '../i18n/common.ts';
import { formatDay, formatFill, formatMark } from '../i18n/format.ts';
import { texts } from '../i18n/language.tsx';
import type { Language } from '../domain/types.ts';
import type { Contents } from '../drawing/groupDrawing.ts';
import type { Offer, OfferChoice } from '../links/offerLink.ts';
import { formatPrice, total } from './money.ts';

const EN = ['', 'This box fits', 'These two boxes fit', 'These three boxes fit', 'These four boxes fit'];
const FR = ['', 'Cette boîte convient', 'Ces deux boîtes conviennent', 'Ces trois boîtes conviennent', 'Ces quatre boîtes conviennent'];

export const offerTexts = texts(
  {
    title: (choices: number): string => (choices === 1 ? 'Your box' : 'Pick your box'),
    intro: (choices: number) => `${EN[choices] ?? `These ${choices} boxes fit`} your products.`,
    offer: (reference: string, client: string) => ['Offer', reference, client && `for ${client}`].filter(Boolean).join(' '),
    validUntil: (day: string) => `Valid until ${day}`,
    perBox: (price: string) => `${price} per box`,
    forBoxes: (boxes: string) => `for ${boxes}`,
    onRequest: 'Price on request',
    insideSizes: (unit: string) => `Inside sizes, in ${unit}.`,
    vat: { excluded: 'Prices without VAT.', included: 'Prices with VAT included.' },
    withVat: { excluded: 'without VAT', included: 'VAT included' },
    products: 'Your products',
    /** One shipment, several times. */
    shipments: (n: string) => `This content, sent ${n} times.`,
    oneShipment: 'For one shipment.',
  },
  {
    title: (choices: number): string => (choices === 1 ? 'Votre boîte' : 'Choisissez votre boîte'),
    intro: (choices: number) => `${FR[choices] ?? `Ces ${choices} boîtes conviennent`} à vos produits.`,
    offer: (reference: string, client: string) => ['Offre', reference, client && `pour ${client}`].filter(Boolean).join(' '),
    validUntil: (day: string) => `Valable jusqu’au ${day}`,
    perBox: (price: string) => `${price} par boîte`,
    forBoxes: (boxes: string) => `pour ${boxes}`,
    onRequest: 'Prix sur demande',
    insideSizes: (unit: string) => `Tailles intérieures, en ${unit}.`,
    vat: { excluded: 'Prix hors TVA.', included: 'Prix TVA comprise.' },
    withVat: { excluded: 'hors TVA', included: 'TVA comprise' },
    products: 'Vos produits',
    shipments: (n: string) => `Ce contenu, envoyé ${n} fois.`,
    oneShipment: 'Pour un envoi.',
  },
);

/** Boxes needed for the whole order, all shipments together. */
export const boxesNeeded = (offer: Offer, choice: OfferChoice): number => choice.boxes * offer.order.shipments;

/** "2 boxes, 94% full" */
export const summaryOf = (boxes: number, fill: number, language: Language): string =>
  `${common[language].boxes(boxes)}, ${language === 'en' ? `${formatFill(fill, 'en')} full` : `${boxes < 2 ? 'remplie' : 'remplies'} à ${formatFill(fill, 'fr')}`}`;

/** Everything one says about a choice, ready to print. */
export const describeChoice = (offer: Offer, choice: OfferChoice, language = offer.language) => {
  const t = offerTexts[language];
  const words = common[language];
  const needed = boxesNeeded(offer, choice);
  const price = choice.price;
  return {
    mark: formatMark(choice, offer.unit, language),
    name: choice.name,
    needed,
    summary: summaryOf(needed, choice.fill, language),
    /** What comes first: the price of everything. */
    total: price === null ? t.onRequest : formatPrice(total(price, needed), offer.currency, language),
    /** "for 2 boxes" is only said with a price. */
    forBoxes: price === null ? '' : t.forBoxes(words.boxes(needed)),
    perBox: price === null ? '' : t.perBox(formatPrice(price, offer.currency, language)),
  };
};

/** What to write under the drawing of a choice when it does not show all that the offer says. */
export const drawingNote = (offer: Offer, contents: Contents, language = offer.language): string => {
  const t = offerTexts[language];
  return [
    contents.length > 0 && offer.order.shipments > 1 && t.oneShipment,
    contents.some(({ items }) => items.length === 0) && common[language].tooManyItems,
  ].filter(Boolean).join(' ');
};

/** "Inside sizes, in cm. Prices without VAT. Valid until 26 January 2027." */
export const smallPrint = (offer: Offer, language = offer.language): string => {
  const t = offerTexts[language];
  const parts = [t.insideSizes(common[language].unitsInText[offer.unit])];
  if (offer.choices.some((choice) => choice.price !== null)) parts.push(t.vat[offer.vat]);
  if (offer.validUntil) parts.push(`${t.validUntil(formatDay(offer.validUntil, language))}.`);
  return parts.join(' ');
};
