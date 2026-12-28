import { beforeEach, describe, expect, test } from 'vitest';
import { exampleDraft } from '../domain/order.ts';
import { changeLine } from '../domain/orderEdit.ts';
import type { Offer } from '../links/offerLink.ts';
import { toUnits } from '../packing/units.ts';
import { buildOffer, offeredIn, type OfferForm } from '../offer/form.ts';
import { today } from '../i18n/format.ts';
import { changeForm, keepOffer, keepPlace, offerStore, readyForm, removeOffer, reopenOffer, restartOffers, returnToTyped } from './offerState.ts';
import { changeBox } from './boxesState.ts';
import { appStore, askToOffer, findBoxes, gapOf, newOrder, restart, resume, setDraft, setGap, showExample, updateSettings } from './state.ts';

const form = () => offerStore.get().form as OfferForm;
const search = () => appStore.get().search as NonNullable<ReturnType<typeof appStore.get>['search']>;
const offer = (): Offer => buildOffer(form(), search(), appStore.get().settings, today()).offer;
const offered = () => offeredIn(form(), search()).map(({ box }) => box.name);
/** The example order, answered, and its offer started. */
const answered = async () => {
  await findBoxes();
  readyForm();
};
const correct = async (quantity: string) => {
  const { draft } = appStore.get();
  setDraft(changeLine(draft, draft.lines[0].id, { quantity }));
  await answered();
};

beforeEach(async () => {
  localStorage.setItem('killian_preferred_unit', 'cm');
  restart();
  restartOffers();
  await answered();
});

describe('one client at a time', () => {
  test('for a corrected order, the prices, the name and the choices of boxes stay', async () => {
    changeForm({ client: 'Zoé', prices: { 'example-C-6440': '3.20' }, offered: form().offered.filter((id) => id !== 'example-C-4330') });
    await correct('3');
    expect(offer()).toMatchObject({ client: 'Zoé', choices: expect.arrayContaining([expect.objectContaining({ name: 'C-6440', price: 3.2 })]) });
    expect(offered()).not.toContain('C-4330');
  });
  test('nothing goes to the next one: neither price, nor currency, nor VAT', async () => {
    changeForm({ client: 'Zoé', prices: { 'example-C-6440': '3.20' }, currency: 'EUR', vat: 'included' });
    expect(offer()).toMatchObject({ currency: 'EUR', vat: 'included' });
    newOrder();
    setDraft({ ...appStore.get().draft, lines: [{ id: 'a', name: '', length: '30', width: '20', height: '20', quantity: '4', upright: false }] });
    await answered();
    expect(offer()).toMatchObject({ client: '', currency: 'CHF', vat: 'excluded' });
    expect(form().prices).toEqual({});
  });
  test('the box one was looking at is offered, even if the offer was already started', () => {
    expect(offered()).not.toContain('C-8640');
    askToOffer('example-C-8640');
    readyForm();
    expect(offered()).toContain('C-8640');
    expect(appStore.get().toOffer).toBeNull();
  });
  test('a price changed in My boxes reaches the offer, unless another was typed for it', () => {
    changeForm({ prices: { 'example-C-4430': '2.00' } });
    changeBox('example-C-6440', { price: 5.55 });
    changeBox('example-C-4430', { price: 9 });
    expect(offer().choices).toMatchObject([{ name: 'C-6440', price: 5.55 }, { name: 'C-4430', price: 2 }, { name: 'C-4330', price: 1.6 }]);
  });
});

describe('references', () => {
  test('two clients never get the same one, and one client keeps it', () => {
    changeForm({ client: 'Anna' });
    const first = form().reference;
    keepOffer(offer());
    changeForm({ note: 'Hello' });
    expect(form().reference).toBe(first);
    changeForm({ client: 'Bruno' });
    expect(form().reference).not.toBe(first);
  });
  test('two offers prepared in two tabs: the second one sent gets another', () => {
    changeForm({ client: 'Bruno' });
    const same = form().reference;
    keepOffer({ ...offer(), client: 'Anna' }); // what the other tab sends
    expect(form().reference).not.toBe(same);
  });
  test('not even after the first offer was deleted', async () => {
    changeForm({ client: 'Anna' });
    const first = form().reference;
    keepOffer(offer());
    removeOffer(offerStore.get().offers[0].id);
    newOrder();
    setDraft(exampleDraft('cm'));
    await answered();
    expect(form().reference).not.toBe(first);
  });
  test('two orders in two tabs, without the names of the clients: each has its own, also after a reload', async () => {
    const first = form().reference;
    const tab = { ...sessionStorage };
    sessionStorage.clear(); // the other tab
    restart();
    restartOffers();
    await answered();
    expect(form().reference).not.toBe(first);
    keepOffer(offer());
    sessionStorage.clear();
    Object.entries(tab).forEach(([key, value]) => sessionStorage.setItem(key, value as string));
    restart();
    restartOffers();
    await answered();
    expect(form().reference).toBe(first);
  });
  test('correcting the order again and again does not use them up', async () => {
    const first = form().reference;
    await correct('3');
    await correct('5');
    expect(form().reference).toBe(first);
  });
  test('the one the seller has typed is never changed', () => {
    changeForm({ client: 'Anna', reference: 'CMD-7', ownReference: true });
    keepOffer(offer());
    changeForm({ client: 'Bruno' });
    expect(form().reference).toBe('CMD-7');
  });
});

test('taking back a deletion takes back nothing else', () => {
  changeForm({ client: 'Anna' });
  keepOffer(offer());
  const [anna] = offerStore.get().offers;
  const undo = removeOffer(anna.id);
  changeForm({ client: 'Carla' });
  keepOffer(offer());
  undo();
  undo(); // twice changes nothing
  expect(offerStore.get().offers.map((saved) => saved.offer.client).sort()).toEqual(['Anna', 'Carla']);
});

describe('an offer opened again', () => {
  const sent = (): Offer => ({
    ...offer(), reference: 'OLD-1', client: 'Anna', unit: 'in', currency: 'GBP', vat: 'included', margin: toUnits(0.4, 'cm'),
    order: { shipments: 1, products: [{ name: 'Tube', length: toUnits(7.0625, 'in'), width: toUnits(5, 'in'), height: toUnits(5, 'in'), quantity: 4, upright: false }] },
  });
  const typed = () => appStore.get().draft.lines.map(({ name }) => name);
  const open = async () => await reopenOffer(offerStore.get().offers[0]) as { missing: number; undo: () => void };
  /** An order of one's own, with an offer started for Bruno. */
  const type = async (name: string) => {
    newOrder();
    const { draft } = appStore.get();
    setDraft({ ...draft, lines: [{ ...exampleDraft('cm').lines[0], name }] });
    await answered();
    changeForm({ client: 'Bruno' });
  };

  test('comes back exactly, in its own unit and money, without touching the settings', async () => {
    const old = sent();
    keepOffer(old);
    await reopenOffer(offerStore.get().offers[0]);
    expect(offer()).toMatchObject({ reference: 'OLD-1', client: 'Anna', unit: 'in', currency: 'GBP', vat: 'included', margin: old.margin, order: old.order });
    expect(gapOf(appStore.get())).toBe(old.margin);
    newOrder();
    expect(gapOf(appStore.get())).toBe(0);
    expect(appStore.get().settings).toMatchObject({ currency: 'CHF', vat: 'excluded', unit: 'cm', margin: 0 });
  });
  test('gives back the order that was being typed, and its offer', async () => {
    changeForm({ client: 'Zoé' });
    const before = { typed: typed(), form: form() };
    keepOffer(sent());
    const opened = await open();
    expect(typed()).toEqual(['Tube']);
    opened.undo();
    expect({ typed: typed(), form: form() }).toEqual(before);
    readyForm();
    expect(form().client).toBe('Zoé');
  });
  test('the order that was being typed waits aside, from one old offer to the next and through a reload', async () => {
    keepOffer(sent());
    await open();
    expect(offerStore.get().aside).toBeNull(); // the example is nobody's order
    await type('Lamp');
    await open();
    await open();
    expect(typed()).toEqual(['Tube']);
    restart();
    restartOffers();
    expect(offerStore.get().aside?.orderId).toBe(appStore.get().orderId);
    returnToTyped();
    expect(typed()).toEqual(['Lamp']);
    expect(form().client).toBe('Bruno');
    expect(offerStore.get().aside).toBeNull();
    resume();
    await expect.poll(() => appStore.get().search).not.toBeNull();
    readyForm();
    expect(form().client).toBe('Bruno');
  });
  test('correcting the offer just sent puts nothing aside: it is the same order', async () => {
    await type('Lamp');
    keepOffer(offer());
    await open();
    expect(offerStore.get().aside).toBeNull();
    setDraft(changeLine(appStore.get().draft, appStore.get().draft.lines[0].id, { quantity: '9' }));
    await open();
    expect(offerStore.get().aside).not.toBeNull();
  });
  test('unless something was typed for another client since, on the same products', async () => {
    await type('Lamp');
    keepOffer(offer());
    changeForm({ client: 'Carla', note: 'On Tuesday' });
    await open();
    expect(form().client).toBe('Bruno');
    returnToTyped();
    expect(form()).toMatchObject({ client: 'Carla', note: 'On Tuesday' });
  });
  test('its undo comes too late once one has gone back to the typed order', async () => {
    keepOffer(sent());
    await type('Lamp');
    const { undo } = await open();
    returnToTyped();
    setDraft(changeLine(appStore.get().draft, appStore.get().draft.lines[0].id, { quantity: '99' }));
    undo();
    expect(appStore.get().draft.lines[0]).toMatchObject({ name: 'Lamp', quantity: '99' });
  });
  test('a new order started while it opens: nothing is said to have failed, and the typed order is not lost', async () => {
    keepOffer(sent());
    await type('Lamp');
    const opening = reopenOffer(offerStore.get().offers[0]);
    const back = keepPlace(); // what the button "New order" does
    newOrder();
    expect(await opening).toBeNull();
    expect(typed()).toEqual(['']);
    back();
    returnToTyped();
    expect(typed()).toEqual(['Lamp']);
  });
  test('a gap changed on it stays its own', async () => {
    keepOffer(sent());
    await reopenOffer(offerStore.get().offers[0]);
    setGap(toUnits(1.5, 'cm'));
    expect(gapOf(appStore.get())).toBe(toUnits(1.5, 'cm'));
    newOrder();
    expect(gapOf(appStore.get())).toBe(0);
  });
});

test('the example, shown again on an emptied order, is not the order of the last client', async () => {
  changeForm({ client: 'Anna', currency: 'EUR' });
  setDraft({ ...appStore.get().draft, lines: [{ ...appStore.get().draft.lines[0], length: '', width: '', height: '', quantity: '', name: '' }] });
  showExample();
  await answered();
  expect(offer()).toMatchObject({ client: '', currency: 'CHF' });
});

test('coming back to an order brings back what was written for its client, even if another offer was started since', async () => {
  changeForm({ client: 'Anna', note: 'On Tuesday', prices: { 'example-C-6440': '1.99' } });
  const back = keepPlace();
  const before = form();
  newOrder();
  setDraft(exampleDraft('cm'));
  await answered();
  expect(form().client).toBe('');
  back();
  readyForm();
  expect(form()).toEqual(before);
});

test('the offers sent from another tab are followed, and never erased', () => {
  changeForm({ client: 'Anna' });
  keepOffer(offer());
  const [anna] = JSON.parse(localStorage.getItem('killian_offers') ?? '[]') as object[];
  offerStore.set({ offers: [] }); // this tab was opened before, and knows nothing of it
  localStorage.setItem('killian_offers', JSON.stringify([anna]));
  window.dispatchEvent(new StorageEvent('storage', { key: 'killian_offers' }));
  changeForm({ client: 'Bruno' });
  keepOffer(offer());
  restartOffers();
  expect(offerStore.get().offers.map((saved) => saved.offer.client)).toEqual(['Bruno', 'Anna']);
});

test('a reload loses nothing: the offer, its box and the client are there again', async () => {
  changeForm({ client: 'Zoé', prices: { 'example-C-6440': '3.20' } });
  appStore.set({ chosen: 2 });
  const before = { offer: offer(), box: search().results[2].box.id };
  restart();
  restartOffers();
  expect(appStore.get().search).toBeNull();
  resume();
  await expect.poll(() => appStore.get().search).not.toBeNull();
  readyForm();
  expect(offer()).toEqual(before.offer);
  expect(search().results[appStore.get().chosen].box.id).toBe(before.box);
});

test('a gap typed by hand becomes the usual one, that of an old offer does not', () => {
  setGap(toUnits(1, 'cm'));
  newOrder();
  expect(gapOf(appStore.get())).toBe(toUnits(1, 'cm'));
  setDraft({ ...appStore.get().draft, margin: 0 });
  expect(gapOf(appStore.get())).toBe(0);
  updateSettings({ language: 'fr' });
  newOrder();
  expect(gapOf(appStore.get())).toBe(toUnits(1, 'cm'));
});
