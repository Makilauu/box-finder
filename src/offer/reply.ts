// The client's answer: a text ready to send, with a link at the end that lets
// the seller's app read it back.
import { formatDay, formatMark, formatNumber } from '../i18n/format.ts';
import { texts } from '../i18n/language.tsx';
import type { Language } from '../domain/types.ts';
import type { Offer, OfferChoice } from '../links/offerLink.ts';
import { replyLink } from '../links/replyLink.ts';
import { formatPrice, total } from './money.ts';
import { offerTexts } from './offerTexts.ts';

const replyTexts = texts(
  {
    hello: 'Hello,',
    yourOffer: 'Your offer',
    subject: (offer: string, mark: string) => `${offer}: ${mark} box`,
    choose: (box: string, count: string) => `We choose the ${box} box. Number of boxes: ${count}.`,
    price: (one: string, all: string, vat: string) => `Price: ${one} per box, ${all} in all, ${vat}.`,
    of: (offer: string, day: string) => `${offer} of ${day}.`,
    openIt: 'To open this answer in Box Finder:',
  },
  {
    hello: 'Bonjour,',
    yourOffer: 'Votre offre',
    subject: (offer: string, mark: string) => `${offer}\u00a0: boîte ${mark}`,
    choose: (box: string, count: string) => `Nous choisissons la boîte ${box}. Nombre de boîtes\u00a0: ${count}.`,
    price: (one: string, all: string, vat: string) => `Prix\u00a0: ${one} par boîte, soit ${all} ${vat}.`,
    of: (offer: string, day: string) => `${offer} du ${day}.`,
    openIt: 'Pour retrouver cette réponse dans Box Finder\u00a0:',
  },
);

export interface Answer {
  subject: string;
  /** The answer without greeting nor link, as shown on the page. */
  sentence: string;
  /** The whole message. */
  body: string;
}

// Some versions of Outlook run all the lines together: each one is a full
// sentence, and the link comes last so that nothing sticks to it.
export const writeAnswer = (
  offer: Offer, choice: OfferChoice, boxes: number, day: string, language: Language, address: (sealed: string) => string,
): Answer => {
  const mark = formatMark(choice, offer.unit, language);
  const box = choice.name && choice.name !== mark ? `${mark} (${choice.name})` : mark;
  const count = formatNumber(boxes, language, 0);
  const link = address(replyLink({
    reference: offer.reference, client: offer.client, date: day, unit: offer.unit, name: choice.name,
    length: choice.length, width: choice.width, height: choice.height, boxes, currency: offer.currency, price: choice.price, vat: offer.vat,
  }));
  const t = { ...offerTexts[language], ...replyTexts[language] };
  const sentence = [
    t.choose(box, count),
    choice.price !== null && t.price(
      formatPrice(choice.price, offer.currency, language), formatPrice(total(choice.price, boxes), offer.currency, language), t.withVat[offer.vat],
    ),
  ].filter(Boolean).join(' ');
  const which = t.offer(offer.reference, '');
  return {
    subject: t.subject(offer.reference ? which : t.yourOffer, mark),
    sentence,
    body: [t.hello, '', sentence, t.of(which, formatDay(offer.date, language)), '', ...(offer.client ? [`${offer.client}.`, ''] : []), t.openIt, link].join('\r\n'),
  };
};

export const mailto = (email: string, { subject, body }: Answer): string =>
  `mailto:${encodeURIComponent(email).replaceAll('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
