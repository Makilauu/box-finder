import { describe, expect, test } from 'vitest';
import { exampleDraft, checkDraft } from '../domain/order.ts';
import type { Order } from '../domain/types.ts';
import { toUnits } from '../packing/units.ts';
import { isLink, open, seal } from './envelope.ts';
import { type Offer, offerLink, readOffer } from './offerLink.ts';
import { packingLink, readPackingSheet } from './packingLink.ts';
import { readReply, replyLink } from './replyLink.ts';

const cm = (value: number) => toUnits(value, 'cm');
const order = checkDraft(exampleDraft('cm')).order as Order;
const offer: Offer = {
  reference: 'D-2026-0142', date: '2026-12-26', validUntil: '2027-01-26', language: 'fr', unit: 'cm',
  company: 'Cartonnerie Exemple SA', email: 'ventes@example.com', client: 'Maison d’Été & Fils', note: 'Livraison sous 5 jours.',
  currency: 'CHF', vat: 'excluded', margin: cm(0.3), order,
  choices: [
    { name: 'C-6440', length: cm(60), width: cm(40), height: cm(40), price: 3.9, boxes: 1, fill: 0.9375 },
    { name: '', length: cm(50.3), width: cm(35.7), height: cm(49.1), price: null, boxes: 2, fill: 0.5 },
  ],
};
const content = (sealed: string) => {
  const opened = open(sealed);
  return opened.state === 'ok' ? opened.content : opened.state;
};

describe('an offer in a link', () => {
  test('comes out exactly as it went in', () => {
    expect(readOffer(content(offerLink(offer)))).toEqual(offer);
  });
  test('is short enough for any mail program and for a QR code', () => {
    expect(offerLink(offer).length).toBeLessThan(500);
    const large = { ...offer, order: { ...order, products: Array.from({ length: 20 }, (_, i) => ({ ...order.products[i % 4], name: `Product reference ${i * 7919}` })) } };
    expect(offerLink(large).length).toBeLessThan(1100);
  });
  test('sizes in inches stay exact', () => {
    const inches = { ...offer, unit: 'in' as const, choices: [{ ...offer.choices[0], length: toUnits(3.9375, 'in') }] };
    expect(readOffer(content(offerLink(inches)))?.choices[0].length).toBe(toUnits(3.9375, 'in'));
  });
});

describe('on its way through mail programs', () => {
  const link = offerLink(offer);
  test('punctuation glued behind the link is ignored', () => {
    for (const tail of ['.', ')', '>', ',', '…', ' ', '%20', '-', '_.', '?utm=x']) expect(open(`#${link}${tail}`).state).toBe('ok');
  });
  test('a link that was cut or changed is recognised', () => {
    for (let cut = 1; cut < 40; cut++) expect(open(link.slice(0, -cut)).state).toBe('damaged');
    let missed = 0;
    for (let i = 2; i < link.length; i++) {
      const changed = link.slice(0, i) + (link[i] === 'A' ? 'B' : 'A') + link.slice(i + 1);
      if (open(changed).state === 'ok') missed++;
    }
    expect(missed).toBe(0);
  });
  test('a link from a newer version, or no link', () => {
    expect(open('o7abcdefgh').state).toBe('unknown');
    expect(open('').state).toBe('none');
    expect(open('#order').state).toBe('none');
  });
  test('the names of the screens are not taken for links', () => {
    for (const screen of ['#order', '#box', '#packing', '#offer', '#offers', '#boxes', '#label', '']) expect(isLink(screen)).toBe(false);
    expect(isLink(`#${link}`)).toBe(true);
  });
});

describe('a link written by someone else', () => {
  test('nonsense gives nothing, never an error', () => {
    for (const bad of [null, 0, 'x', [], {}, [[]], ['a', 1, 1, 'fr', 'km'], Array(14).fill(1e9), Array(14).fill([])]) {
      expect(readOffer(content(seal('o', bad)))).toBeNull();
      expect(readPackingSheet(content(seal('p', bad)))).toBeNull();
      expect(readReply(content(seal('r', bad)))).toBeNull();
    }
  });
  test('absurd sizes, quantities and prices are refused', () => {
    const read = (change: Partial<Offer>) => readOffer(content(offerLink({ ...offer, ...change })));
    expect(read({ choices: [{ ...offer.choices[0], length: -5 }] })).toBeNull();
    expect(read({ order: { ...order, products: [{ ...order.products[0], quantity: 1e12 }] } })).toBeNull();
    expect(read({ choices: [{ ...offer.choices[0], price: -1 }] })?.choices[0].price).toBeNull();
    expect(read({ company: `${'x'.repeat(500)}\n\u0000` })?.company).toHaveLength(80);
  });
  test('a small link that swells into something huge is refused', () => {
    expect(open(seal('o', ' '.repeat(5_000_000))).state).toBe('damaged');
  });
});

test('how to pack a box, in a link', () => {
  const sheet = { language: 'en' as const, unit: 'mm' as const, boxName: 'C-6440', size: { length: cm(60), width: cm(40), height: cm(40) }, margin: 0, order };
  expect(readPackingSheet(content(packingLink(sheet)))).toEqual(sheet);
});

test('the answer of a client, in a link', () => {
  const reply = {
    reference: 'D-1', client: 'Zoé', date: '2027-01-02', unit: 'cm' as const, name: 'C-6440', length: cm(60), width: cm(40), height: cm(40),
    boxes: 3, currency: 'EUR' as const, price: 0.625, vat: 'included' as const,
  };
  expect(readReply(content(replyLink(reply)))).toEqual(reply);
});
