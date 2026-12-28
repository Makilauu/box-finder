import { beforeEach, describe, expect, test } from 'vitest';
import type { Backup } from '../domain/backup.ts';
import { BOXES_KEY, loadBoxes } from '../domain/boxes.ts';
import type { Box } from '../domain/types.ts';
import type { SavedOffer } from '../offer/offers.ts';
import { changeBox, importBoxes, putBoxes, removeBox, restoreBackup } from './boxesState.ts';
import { offerStore, setOffers } from './offerState.ts';
import { appStore, followOtherTabs, restart, updateSettings } from './state.ts';

const box = (id: string, price?: number): Box => ({ id, name: id, dimensions: { length: 30, width: 20, height: 10 }, unit: 'cm', visible: true, ...(price ? { price } : {}) });
const boxes = () => appStore.get().boxes;

const ids = () => boxes().map(({ id }) => id).join('');
const settings = () => appStore.get().settings;
const offer = (id: string) => ({ id }) as SavedOffer;
const offerIds = () => offerStore.get().offers.map(({ id }) => id).join('');

beforeEach(() => {
  restart();
  offerStore.set({ offers: [] });
});

test('taking back the second box leaves what was done to the first', () => {
  putBoxes([box('a')]);
  const undo = putBoxes([box('b')]);
  changeBox('a', { price: 2 });
  undo();
  expect(boxes()).toEqual([box('a', 2)]);
});

test('taking back an import gives back the boxes it had replaced, and only them', () => {
  putBoxes([box('a', 1), box('b', 1)]);
  const undo = putBoxes([box('a', 5), box('c', 5)]);
  removeBox('b');
  undo();
  expect(boxes()).toEqual([box('a', 1)]);
});

test('taking back an import leaves the money somebody has chosen since', () => {
  const chf = { currency: 'CHF', vat: 'excluded' } as const;
  importBoxes([box('a')], { currency: 'EUR', vat: 'included' })();
  expect(settings()).toMatchObject(chf);
  const undo = importBoxes([box('a')], chf);
  updateSettings({ currency: 'EUR', vat: 'included' });
  undo();
  expect(settings()).toMatchObject({ currency: 'EUR', vat: 'included' });
});

test('several boxes deleted in a row all go back to their place', () => {
  putBoxes([...'abcdef'].map((id) => box(id)));
  const undos = [...'bdca'].map(removeBox);
  putBoxes([box('g')]);
  expect(ids()).toBe('efg');
  undos.reverse().forEach((undo) => undo());
  expect(ids()).toBe('abcdefg');
});

describe('restoring a copy', () => {
  const copy = (changes: Partial<Backup> = {}): Backup => ({
    day: '2026-12-01', boxes: [box('f')], offers: [offer('f')],
    settings: { language: 'fr', unit: 'mm', margin: 5, currency: 'EUR', vat: 'included', company: 'Copy Ltd', email: 'copy@example.com' }, ...changes,
  });
  beforeEach(() => {
    putBoxes([box('a'), box('b')]);
    setOffers([offer('a')]);
    updateSettings({ language: 'en', unit: 'cm', margin: 0, currency: 'CHF', vat: 'excluded', company: 'Before', email: '' });
  });

  test('puts its boxes, its offers and its settings in place, not the language nor the unit', () => {
    restoreBackup(copy());
    expect([ids(), offerIds()]).toEqual(['f', 'f']);
    expect(settings()).toEqual({ ...copy().settings, language: 'en', unit: 'cm' });
  });
  test('can be taken back, and what was done since stays', () => {
    const undo = restoreBackup(copy());
    putBoxes([box('new')]);
    setOffers([offer('n'), ...offerStore.get().offers]);
    updateSettings({ language: 'fr', email: 'typed@example.com' });
    undo();
    expect(boxes().map(({ id }) => id)).toEqual(['a', 'b', 'new']);
    expect(offerIds()).toBe('na');
    expect(settings()).toEqual({ language: 'fr', unit: 'cm', margin: 0, currency: 'CHF', vat: 'excluded', company: 'Before', email: 'typed@example.com' });
  });
  test('a copy without boxes shows the examples, and they leave when it is taken back', () => {
    const undo = restoreBackup(copy({ boxes: [] }));
    expect(boxes().every(({ isExample }) => isExample)).toBe(true);
    undo();
    expect(ids()).toBe('ab');
  });
  test('taken back, the examples come back too', () => {
    localStorage.clear();
    restart();
    const examples = boxes();
    restoreBackup(copy())();
    expect(boxes()).toEqual(examples);
  });
});

test('boxes changed in another tab are followed, then not erased', () => {
  putBoxes([box('a')]);
  const stop = followOtherTabs();
  localStorage.setItem(BOXES_KEY, JSON.stringify([box('a', 4), box('b')]));
  window.dispatchEvent(new StorageEvent('storage', { key: BOXES_KEY }));
  stop();
  expect(boxes()).toEqual([box('a', 4), box('b')]);
  putBoxes([box('c')]);
  expect(loadBoxes('cm')).toEqual([box('a', 4), box('b'), box('c')]);
});

test('the examples come back when the first box of the seller’s own is taken back', () => {
  const examples = boxes();
  const undo = putBoxes([box('a')]);
  expect(boxes()).toHaveLength(1);
  undo();
  expect(boxes()).toEqual(examples);
});
