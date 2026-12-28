import { describe, expect, test } from 'vitest';
import { exampleBoxes } from '../domain/boxes.ts';
import { checkDraft, exampleDraft } from '../domain/order.ts';
import { searchBoxes } from '../domain/search.ts';
import { loadSettings } from '../domain/settings.ts';
import type { BoxResult, Order } from '../domain/types.ts';
import { buildOffer, endOf, forChoice, offeredIn, type OfferForm, priceText, readForm, reopenForm, startForm } from './form.ts';

const order = checkDraft(exampleDraft('cm')).order as Order;
const search = await searchBoxes(order, exampleBoxes('cm'), 0);
const settings = { ...loadSettings(), unit: 'cm' as const, company: 'Example Boxes', email: 'sales@example.com' };
const form = startForm(search, settings, '261226-1');
const build = (changes: Partial<typeof form> = {}, other: Partial<typeof settings> = {}) =>
  buildOffer({ ...form, ...changes }, search, { ...settings, ...other }, '2026-12-26');
const names = (of: OfferForm, on = search) => offeredIn(of, on).map(({ box }) => box.name);

describe('a new offer', () => {
  test('starts with a real choice (one box, two or three), at the prices of My boxes, for 30 days', () => {
    const { offer, problems } = build();
    expect(problems).toEqual([]);
    expect(offer.choices.map(({ name, price }) => [name, price])).toEqual([['C-6440', 3.9], ['C-4430', 2.1], ['C-4330', 1.6]]);
    expect(offer.validUntil).toBe('2027-01-25');
  });
  test('when all the boxes that work are alone in their case, offers the next ones too', () => {
    const large = search.results.filter(({ boxes }) => boxes === 1);
    expect(forChoice(large).map(({ box }) => box.name)).toEqual(['C-6440', 'C-6540', 'C-8640']);
  });
  test('a price typed for this offer wins, an empty one means "on request"', () => {
    const { offer } = build({ prices: { 'example-C-6440': '3,50', 'example-C-4430': '' } });
    expect(offer.choices.map(({ price }) => price)).toEqual([3.5, null, 1.6]);
  });
  test('has the box one was looking at, in the place of the last one', () => {
    const wanted = startForm(search, settings, 'x', null, 'example-C-6540');
    expect(names(wanted)).toEqual(['C-6440', 'C-6540', 'C-4430']);
  });
});

const corrected = await searchBoxes({ ...order, products: order.products.slice(0, 2) }, exampleBoxes('cm'), 0);
describe('the same client, once the order has been corrected', () => {
  const again = (changes: Partial<OfferForm>) => startForm(corrected, settings, 'x', { ...form, ...changes });

  test('keeps all that was typed: name, reference, prices', () => {
    const next = again({ client: 'Zoé', prices: { 'example-C-6440': '3.20' }, currency: 'EUR' });
    expect(next).toMatchObject({ client: 'Zoé', reference: '261226-1', currency: 'EUR', searchKey: corrected.key });
    expect(priceText(next, corrected.results.find(({ box }) => box.name === 'C-6440') as BoxResult, settings)).toBe('3.20');
  });
  test('a box taken off stays off, a box added stays, the others are chosen again', () => {
    const untouched = names(again({}), corrected);
    const less = again({ offered: form.offered.filter((id) => id !== 'example-C-6440') });
    expect(names(less, corrected)).toEqual(untouched.filter((name) => name !== 'C-6440'));
    const more = again({ offered: [...form.offered, 'example-C-8640'] });
    expect(names(more, corrected)).toEqual(expect.arrayContaining([...untouched, 'C-8640']));
    // And so on, the next times too.
    expect(names(startForm(search, settings, 'x', less))).not.toContain('C-6440');
    expect(names(startForm(search, settings, 'x', more))).toContain('C-8640');
  });
});

test('an offer may have its own money and unit', () => {
  expect(build().offer).toMatchObject({ currency: 'CHF', vat: 'excluded', unit: 'cm' });
  expect(build({ currency: 'EUR', vat: 'included', unit: 'in' }).offer).toMatchObject({ currency: 'EUR', vat: 'included', unit: 'in' });
});

test('a form saved in the tab is read back, and anything else is refused', () => {
  const full: OfferForm = { ...form, client: 'Zoé', prices: { a: '1' }, currency: 'EUR', vat: 'included', unit: 'mm' };
  expect(readForm(JSON.parse(JSON.stringify(full)))).toEqual(full);
  expect(readForm(JSON.parse(JSON.stringify(form)))).toEqual(form);
  for (const wrong of [null, 5, {}, { ...form, offered: 'all' }, { ...form, client: 3 }]) expect(readForm(wrong)).toBeNull();
  expect(readForm({ ...form, prices: { a: 1, b: '2' }, currency: 'XXX', unit: 'km' })).toEqual({ ...form, prices: { b: '2' } });
});

test('a price typed in another currency than the offer is not a price', () => {
  const typed = (text: string, currency: 'GBP' | 'EUR') => build({ currency, prices: { 'example-C-6440': text } });
  for (const text of ['€3.90', '3.90 fr', '3.90fr']) expect(typed(text, 'GBP').problems).toEqual([{ what: 'price', box: 'example-C-6440' }]);
  expect(typed('3,90 EUR', 'EUR')).toMatchObject({ problems: [], offer: { choices: [{ price: 3.9 }, {}, {}] } });
});

test('what stops an offer from being sent is said, one by one', () => {
  expect(build({ offered: [] }).problems).toEqual([{ what: 'nothing' }]);
  expect(build({ prices: { 'example-C-6440': 'cheap' } }).problems).toEqual([{ what: 'price', box: 'example-C-6440' }]);
  expect(build({}, { email: 'sales at example' }).problems).toEqual([{ what: 'email' }]);
  expect(build({ validUntil: '2026-12-25' }).problems).toEqual([{ what: 'date' }]);
  expect(build({ validUntil: '' }, { email: '' }).problems).toEqual([]);
});

test('a saved offer comes back in the form, and boxes that are gone are counted', () => {
  const { offer } = build({ client: 'Zoé', prices: { 'example-C-6440': '0.625' } });
  expect(reopenForm(offer, search, 'en')).toMatchObject({ missing: 0, form: { client: 'Zoé', offered: form.offered, prices: { 'example-C-6440': '0.625' } } });
  const fewer = { ...search, results: search.results.slice(1) };
  expect(reopenForm(offer, fewer, 'en')).toMatchObject({ missing: 1, form: { offered: form.offered.slice(1) } });
});

test('an offer is valid 30 days from the day it leaves, unless another end was chosen', () => {
  // Written one day, sent the next.
  const { offer: late } = buildOffer(form, search, settings, '2026-12-27');
  expect(late.validUntil).toBe('2027-01-26');
  // Opened again later, it starts again.
  const end = (validUntil?: string) => endOf(reopenForm(build(validUntil === undefined ? {} : { validUntil }).offer, search, 'en').form, '2027-01-20');
  expect(endOf(reopenForm(late, search, 'en').form, '2027-01-20')).toBe('2027-02-19');
  expect(end()).toBe('2027-02-19');
  expect(end('2027-03-31')).toBe('2027-03-31');
  expect(end('')).toBe('');
});
