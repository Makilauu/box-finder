import { describe, expect, test } from 'vitest';
import { checkDraft, exampleDraft } from '../domain/order.ts';
import type { Order } from '../domain/types.ts';
import { open } from '../links/envelope.ts';
import { type Offer, offerLink } from '../links/offerLink.ts';
import { readReply } from '../links/replyLink.ts';
import { toUnits } from '../packing/units.ts';
import { emailTable } from './emailTable.ts';
import { formatPrice, readPrice, total, typedPrice } from './money.ts';
import { compareReply, giveReference, loadOffers, rememberOffer, saveOffers } from './offers.ts';
import { describeChoice, drawingNote, offerTexts, smallPrint } from './offerTexts.ts';
import { mailto, writeAnswer } from './reply.ts';

const cm = (value: number) => toUnits(value, 'cm');
const size = (length: number, width: number, height: number) => ({ length: cm(length), width: cm(width), height: cm(height) });
const order = checkDraft(exampleDraft('cm')).order as Order;
const offer: Offer = {
  reference: '261226-1', date: '2026-12-26', validUntil: '2027-01-26', language: 'en', unit: 'cm', company: 'Example Boxes', email: 'sales@example.com',
  client: 'Zoé & Co', note: '', currency: 'CHF', vat: 'excluded', margin: 0, order,
  choices: [
    { ...size(60, 40, 40), name: 'C-6440', price: 3.9, boxes: 1, fill: 0.9375 },
    { ...size(40, 30, 30), name: 'C-4330', price: 1.6, boxes: 3, fill: 0.83 },
    { ...size(80, 60, 40), name: '', price: null, boxes: 1, fill: 0.47 },
  ],
};
const address = (sealed: string) => `https://boxfinder.borowiec.ch/shared#${sealed}`;

describe('prices', () => {
  test.each([
    ['3.90', 3.9], ['3,90', 3.9], ['CHF 3.90', 3.9], ["1'234.50", 1234.5], ['1 234,50 €', 1234.5], ['0.625', 0.625], ['0', 0], ['$5', 5],
  ])('%s is read', (text, price) => expect(readPrice(text)).toEqual({ state: 'ok', price }));
  test('nothing typed is not zero, and nonsense is wrong', () => {
    expect(readPrice('  ').state).toBe('empty');
    for (const text of ['abc', '-1', '3.9.0', 'CHF', '1e5', '999999999']) expect(readPrice(text).state).toBe('wrong');
  });
  test('totals are worked out before rounding', () => {
    expect(total(0.625, 1000)).toBe(625);
    expect(total(1.6, 3)).toBe(4.8);
    expect(total(0.333, 3)).toBe(1);
    expect(total(1.005, 1)).toBe(1.01);
  });
  test('written the way each country does', () => {
    expect(formatPrice(1234.5, 'CHF', 'en')).toBe('CHF\u00a01,234.50');
    expect(formatPrice(1234.5, 'CHF', 'fr')).toBe('CHF\u00a01’234.50');
    expect(formatPrice(1234.5, 'EUR', 'fr')).toBe('1\u00a0234,50\u00a0€');
    expect(formatPrice(1234567.5, 'EUR', 'en')).toBe('€1,234,567.50');
    expect(formatPrice(0.625, 'CHF', 'en')).toBe('CHF\u00a00.625');
  });
  test('as typed in a field', () => {
    expect([typedPrice(3.9, 'EUR', 'en'), typedPrice(0.625, 'EUR', 'fr'), typedPrice(null, 'EUR', 'en'), typedPrice(0, 'EUR', 'en')]).toEqual(['3.90', '0,625', '', '0.00']);
    // Francs take a point in French too, in the field as in the total next to it.
    expect([typedPrice(3.9, 'CHF', 'fr'), formatPrice(3.9, 'CHF', 'fr')]).toEqual(['3.90', 'CHF\u00a03.90']);
  });
});

describe('the words of an offer', () => {
  test('the total comes first, then the price of one box', () => {
    const [one, three, none] = offer.choices.map((choice) => describeChoice(offer, choice));
    expect(one).toMatchObject({ mark: '60×40×40', summary: '1 box, 94% full', total: 'CHF\u00a03.90', perBox: 'CHF\u00a03.90 per box' });
    expect(three).toMatchObject({ total: 'CHF\u00a04.80', forBoxes: 'for 3 boxes', perBox: 'CHF\u00a01.60 per box' });
    expect(none).toMatchObject({ total: 'Price on request', forBoxes: '', perBox: '' });
  });
  test('several shipments multiply the boxes', () => {
    const many = { ...offer, order: { ...order, shipments: 300 } };
    expect(describeChoice(many, offer.choices[1])).toMatchObject({ needed: 900, total: 'CHF\u00a01,440.00' });
  });
  test('French agrees with the number', () => {
    expect(describeChoice(offer, offer.choices[0], 'fr').summary).toBe('1\u00a0boîte, remplie à 94\u00a0%');
    expect(describeChoice(offer, offer.choices[1], 'fr').summary).toBe('3\u00a0boîtes, remplies à 83\u00a0%');
    expect([1, 2, 5].map(offerTexts.fr.intro)).toEqual(['Cette boîte convient à vos produits.', 'Ces deux boîtes conviennent à vos produits.', 'Ces 5 boîtes conviennent à vos produits.']);
  });
  test('what a drawing does not show is written under it', () => {
    const many = { ...offer, order: { ...order, shipments: 150 } };
    const full = [{ repeat: 1, items: [] }];
    const drawn = [{ repeat: 2, items: [{ product: 0, x: 0, y: 0, z: 0, ...size(30, 20, 20) }] }];
    expect(drawingNote(offer, drawn)).toBe('');
    expect(drawingNote(many, drawn, 'fr')).toBe('Pour un envoi.');
    expect(drawingNote(offer, full)).toBe('Too many items to draw them one by one.');
    expect(drawingNote(many, full)).toBe('For one shipment. Too many items to draw them one by one.');
    expect(drawingNote(many, [])).toBe(''); // no drawing yet
  });
  test('the small print', () => {
    expect(smallPrint(offer)).toBe('Inside sizes, in cm. Prices without VAT. Valid until 26\u00a0January 2027.');
    expect(smallPrint({ ...offer, validUntil: '', choices: [offer.choices[2]] }, 'fr')).toBe('Tailles intérieures, en cm.');
  });
});

describe('the answer of the client', () => {
  test('in French, with and without a reference', () => {
    const { subject, sentence, body } = writeAnswer(offer, offer.choices[1], 3, '2027-01-02', 'fr', address);
    expect(subject).toBe('Offre 261226-1\u00a0: boîte 40×30×30');
    expect(sentence).toBe('Nous choisissons la boîte 40×30×30 (C-4330). Nombre de boîtes\u00a0: 3. Prix\u00a0: CHF\u00a01.60 par boîte, soit CHF\u00a04.80 hors TVA.');
    expect(body).toContain('Offre 261226-1 du 26\u00a0décembre 2026.');
    const unnamed = writeAnswer({ ...offer, reference: '' }, offer.choices[1], 3, '2027-01-02', 'fr', address);
    expect(unnamed.subject).toBe('Votre offre\u00a0: boîte 40×30×30');
    expect(unnamed.body).toContain('\r\nOffre du 26\u00a0décembre 2026.');
  });
  const answer = writeAnswer(offer, offer.choices[1], 3, '2027-01-02', 'en', address);
  test('says everything in words', () => {
    expect(answer.sentence).toBe('We choose the 40×30×30 (C-4330) box. Number of boxes: 3. Price: CHF\u00a01.60 per box, CHF\u00a04.80 in all, without VAT.');
    expect(answer.subject).toBe('Offer 261226-1: 40×30×30 box');
    expect(answer.body).toContain('Offer 261226-1 of 26\u00a0December 2026.');
  });
  test('the link comes last and can be read back', () => {
    const link = answer.body.split('#').at(-1) as string;
    const opened = open(link);
    expect(answer.body.endsWith(link)).toBe(true);
    expect(opened.state === 'ok' && readReply(opened.content)).toMatchObject({ reference: '261226-1', client: 'Zoé & Co', name: 'C-4330', boxes: 3, price: 1.6, date: '2027-01-02' });
  });
  test('fits in the address of an email, accents and & included', () => {
    const url = mailto('sales@example.com', writeAnswer(offer, offer.choices[1], 3, '2027-01-02', 'fr', address));
    expect(url.length).toBeLessThan(2000);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('sales@example.com');
    expect(parsed.searchParams.get('body')).toContain('Zoé & Co.');
  });
  test('without a price, no price is mentioned', () => {
    expect(writeAnswer(offer, offer.choices[2], 1, '2027-01-02', 'en', address).sentence).toBe('We choose the 80×60×40 box. Number of boxes: 1.');
  });
});

describe('the table for an email', () => {
  test('what the seller and the client typed cannot break the table', () => {
    const { html, text } = emailTable({ ...offer, reference: '<img src=x onerror=1>', choices: [{ ...offer.choices[0], name: '"><script>' }] }, address('o1x'));
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain('&quot;&gt;&lt;script&gt;');
    expect(text).toContain('"><script>');
  });
  test('the text version holds the same facts', () => {
    const { text } = emailTable(offer, address(offerLink(offer)));
    expect(text).toContain('- 40×30×30 (C-4330): 3 boxes, 83% full, CHF\u00a04.80 (CHF\u00a01.60 per box)');
    expect(text).toMatch(/See the boxes and choose: https:\/\/\S+$/);
  });
  test('in French, the space before a colon never breaks', () => {
    const { text } = emailTable({ ...offer, language: 'fr' }, address('o1x'));
    expect(text).toContain('- 40×30×30 (C-4330)\u00a0: 3\u00a0boîtes');
    expect(text).toContain('Voir les boîtes et choisir\u00a0: https://');
    expect(text + writeAnswer(offer, offer.choices[0], 1, '2027-01-02', 'fr', address).body).not.toMatch(/ [:;?!%]/);
  });
  test('a single box is not a choice', () => {
    const { html, text } = emailTable({ ...offer, choices: [offer.choices[0]] }, address('o1x'));
    expect(html + text).toContain('See the box and answer');
    expect(html + text).not.toMatch(/choose/);
  });
});

describe('the offers kept in the browser', () => {
  test('sending the same offer twice makes one entry, a corrected one makes another', () => {
    const once = rememberOffer([], offer, 1);
    expect(rememberOffer(once, offer, 2)).toHaveLength(1);
    expect(rememberOffer(once, { ...offer, choices: [offer.choices[0]] }, 2)).toHaveLength(2);
  });
  test('the one that has just left comes first, even when it is an older one sent again', () => {
    const dearer = { ...offer, choices: offer.choices.map((choice) => ({ ...choice, price: 4.9 })) };
    const offers = rememberOffer(rememberOffer(rememberOffer([], offer, 1), dearer, 2), offer, 3);
    expect(offers.map(({ savedAt, offer: { choices } }) => [savedAt, choices[1].price])).toEqual([[3, 1.6], [2, 4.9]]);
    // So its answer is simply what was offered.
    const reply = { ...offer.choices[1], reference: offer.reference, client: offer.client, date: offer.date, unit: 'cm' as const, currency: 'CHF' as const, vat: 'excluded' as const, boxes: 3 };
    expect(compareReply(reply, offers, offer.date)).toMatchObject({ differences: [] });
  });
  test('come back as they were', () => {
    const offers = rememberOffer([], offer, 1);
    expect(saveOffers(offers)).toBe(true);
    expect(loadOffers()).toEqual(offers);
  });
  test('what cannot be read is skipped, the rest stays', () => {
    localStorage.setItem('killian_offers', JSON.stringify([{ link: 'o1broken' }, null, { id: 'a', savedAt: 5, link: offerLink(offer) }]));
    expect(loadOffers()).toMatchObject([{ id: 'a', savedAt: 5 }]);
  });
  test('references are never given twice, whatever has become of the offers', () => {
    const give = (offers = [offer], day = '2026-12-26') => giveReference(day, offers.flatMap((one) => rememberOffer([], one)));
    expect(give([])).toBe('261226-1');
    expect(give([])).toBe('261226-2'); // the first one was deleted, or is being written in another tab
    expect(give([{ ...offer, reference: '261226-7' }])).toBe('261226-8'); // a list brought back from a file
    expect(give([{ ...offer, reference: 'CMD-99' }])).toBe('261226-9');
    expect(give([], '2026-12-27')).toBe('261227-1');
  });
  test('an answer is compared with what was sent', () => {
    const offers = rememberOffer([], offer);
    const reply = { ...offer.choices[1], reference: offer.reference, client: offer.client, date: '2027-01-02', unit: 'cm' as const, currency: 'CHF' as const, vat: 'excluded' as const, boxes: 3 };
    expect(compareReply(reply, offers, reply.date)).toMatchObject({ state: 'known', differences: [] });
    expect(compareReply({ ...reply, price: 0.16 }, offers, reply.date)).toMatchObject({ differences: [{ what: 'price', sent: 1.6, received: 0.16 }] });
    expect(compareReply({ ...reply, boxes: 2 }, offers, reply.date)).toMatchObject({ differences: [{ what: 'fewer', needed: 3 }] });
    expect(compareReply({ ...reply, name: 'X' }, offers, reply.date)).toMatchObject({ differences: [{ what: 'box' }] });
    expect(compareReply({ ...reply, reference: 'other' }, offers, reply.date)).toEqual({ state: 'unknown' });
    expect(compareReply({ ...reply, client: 'Someone else' }, offers, reply.date)).toMatchObject({ differences: [{ what: 'client' }] });
    expect(compareReply({ ...reply, boxes: 30 }, offers, reply.date)).toMatchObject({ differences: [{ what: 'more', needed: 3 }] });
  });
  test('the same figure with VAT and without is not the same price', () => {
    const offers = rememberOffer([], offer);
    const reply = { ...offer.choices[1], reference: offer.reference, client: offer.client, date: offer.date, unit: 'cm' as const, currency: 'CHF' as const, vat: 'included' as const, boxes: 3 };
    expect(compareReply(reply, offers, offer.date)).toMatchObject({ differences: [{ what: 'vat' }] });
    // Without a price, there is nothing to say of VAT.
    const free = { ...offer, choices: [{ ...offer.choices[1], price: null }] };
    expect(compareReply({ ...reply, price: null }, rememberOffer([], free), offer.date)).toMatchObject({ differences: [] });
  });
  test('without a reference, two offers are two offers, and an answer that suits both is not kept by itself', () => {
    const vases = { ...offer, reference: '' };
    const lamps = { ...vases, order: { ...order, products: order.products.slice(1) } };
    const offers = rememberOffer(rememberOffer([], vases, 1), lamps, 2);
    const reply = { ...offer.choices[1], reference: '', client: offer.client, date: offer.date, unit: 'cm' as const, currency: 'CHF' as const, vat: 'excluded' as const, boxes: 3 };
    expect(compareReply(reply, offers, offer.date)).toMatchObject({ differences: [{ what: 'several' }] });
    const dearer = { ...lamps, choices: lamps.choices.map((choice) => ({ ...choice, price: 9 })) };
    expect(compareReply(reply, rememberOffer(rememberOffer([], vases, 1), dearer, 2), offer.date)).toMatchObject({ saved: { savedAt: 1 }, differences: [] });
  });
  test('the date of an answer is written by the client: it is never enough', () => {
    const offers = rememberOffer([], { ...offer, date: '2026-12-26', validUntil: '2027-01-25' });
    const reply = { ...offer.choices[1], reference: offer.reference, client: offer.client, date: '2027-01-02', unit: 'cm' as const, currency: 'CHF' as const, vat: 'excluded' as const, boxes: 3 };
    const says = (date: string, day: string) => {
      const comparison = compareReply({ ...reply, date }, offers, day);
      return comparison.state === 'known' && comparison.differences.map(({ what }) => what);
    };
    expect(says('2027-01-02', '2027-01-03')).toEqual([]);
    expect(says('2026-12-25', '2026-12-26')).toEqual([]); // still yesterday where the client lives
    expect(says('2027-01-26', '2027-01-26')).toEqual(['ended']);
    expect(says('2027-01-25', '2027-02-10')).toEqual(['ended']);
    expect(says('', '2027-01-03')).toEqual(['date']);
    expect(says('2026-01-02', '2027-01-03')).toEqual(['date']);
  });
  test('an answer to an older version of an offer says so', () => {
    const first = rememberOffer([], offer, 1);
    const offers = rememberOffer(first, { ...offer, choices: offer.choices.map((choice) => ({ ...choice, price: 4.9 })) }, 2);
    const reply = { ...offer.choices[1], reference: offer.reference, client: offer.client, date: offer.date, unit: 'cm' as const, currency: 'CHF' as const, vat: 'excluded' as const, boxes: 3 };
    expect(compareReply(reply, offers, offer.date)).toMatchObject({ saved: { savedAt: 1 }, differences: [{ what: 'replaced' }] });
    expect(compareReply({ ...reply, price: 4.9 }, offers, offer.date)).toMatchObject({ saved: { savedAt: 2 }, differences: [] });
  });
});
