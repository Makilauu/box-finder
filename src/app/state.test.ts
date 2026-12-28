import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { stopSearch } from '../packing/client.ts';
import { changeLine } from '../domain/orderEdit.ts';
import { loadSettings, saveSettings, SETTINGS_KEY } from '../domain/settings.ts';
import { canSave, noteSaved } from './saving.ts';
import { appStore, bringBack, findBoxes, followOtherTabs, isOutOfDate, newOrder, restart, setBoxes, setDraft, updateSettings } from './state.ts';

/** A worker that never answers, unless the test makes it fail. */
class SlowWorker {
  static last: SlowWorker | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  constructor() {
    SlowWorker.last = this;
  }
  postMessage() {}
  terminate() {}
}

beforeEach(() => {
  localStorage.setItem('killian_preferred_unit', 'cm');
  restart();
});
afterEach(() => {
  stopSearch();
  vi.unstubAllGlobals();
});

describe('looking for the boxes', () => {
  test('gives the answer, or what is wrong with the order', async () => {
    expect(await findBoxes()).toEqual([]);
    expect(appStore.get().search?.results[0].box.name).toBe('C-6440');

    const { draft } = appStore.get();
    setDraft(changeLine(draft, draft.lines[2].id, { height: '' }));
    expect(await findBoxes()).toEqual([{ line: draft.lines[2].id, field: 'height' }]);
  });

  test('stopped: back to rest, without an error, and the answer from before stays', async () => {
    await findBoxes();
    const before = appStore.get().search;
    vi.stubGlobal('Worker', SlowWorker);
    const searching = findBoxes();
    expect(appStore.get().searching).toBe(true);
    stopSearch();
    expect(await searching).toEqual([]);
    expect(appStore.get()).toMatchObject({ searching: false, failed: false });
    expect(appStore.get().search).toBe(before);
  });

  test('replaced by a newer search: still searching', async () => {
    vi.stubGlobal('Worker', SlowWorker);
    const first = findBoxes();
    const second = findBoxes();
    await first;
    expect(appStore.get().searching).toBe(true);
    stopSearch();
    await second;
    expect(appStore.get().searching).toBe(false);
  });

  test('when the engine breaks, the app says so', async () => {
    vi.stubGlobal('Worker', SlowWorker);
    const searching = findBoxes();
    SlowWorker.last?.onmessage?.({ data: 'ready' });
    SlowWorker.last?.onerror?.({ message: 'out of memory' });
    await searching;
    expect(appStore.get()).toMatchObject({ searching: false, failed: true });
  });
});

test('showing an order in inches does not make its answer out of date', async () => {
  setBoxes([{ id: 'own', name: 'Own', dimensions: { length: 60, width: 40, height: 40 }, unit: 'cm', visible: true }]);
  const { draft } = appStore.get();
  setDraft(changeLine(draft, draft.lines[3].id, { quantity: '3' }));
  await findBoxes();
  updateSettings({ unit: 'in' });
  expect(appStore.get().draft.lines[3].length).toBe('5.906');
  expect(isOutOfDate(appStore.get())).toBe(false);
});

test('the example follows the language, and so does its answer', async () => {
  const names = () => [appStore.get().draft.lines[0].name, appStore.get().search?.order.products[0].name];
  await findBoxes();
  updateSettings({ language: 'fr' });
  expect(names()).toEqual(['Corps de vanne', 'Corps de vanne']);
  updateSettings({ unit: 'mm' });
  expect(names()[0]).toBe('Corps de vanne');
  restart();
  expect(names()[0]).toBe('Corps de vanne');

  const { draft } = appStore.get();
  setDraft(changeLine(draft, draft.lines[0].id, { quantity: '5' }));
  await findBoxes();
  updateSettings({ language: 'en' });
  expect(names()).toEqual(['Corps de vanne', 'Corps de vanne']); // it is the person's own order now
});

test('a new order can be taken back, with its answer', async () => {
  await findBoxes();
  const before = appStore.get();
  newOrder();
  expect(appStore.get()).toMatchObject({ search: null, draft: { lines: [{ name: '' }] } });
  bringBack(before);
  expect(appStore.get()).toEqual(before);
  restart();
  expect(appStore.get().draft).toEqual(before.draft);
});

test('an order taken back after a change of unit has its sizes in the unit of now', () => {
  setDraft({ unit: 'cm', shipments: '1', lines: [{ id: 'a', name: 'Tube', length: '30', width: '20', height: '10', quantity: '1', upright: false }] });
  const before = appStore.get();
  newOrder();
  updateSettings({ unit: 'mm' });
  bringBack(before);
  expect(appStore.get().draft).toMatchObject({ unit: 'mm', lines: [{ length: '300', width: '200', height: '100' }] });
});

test('the answer of an order never arrives on the next one', async () => {
  const running = findBoxes(); // without a worker, nothing can stop it
  newOrder();
  await running;
  expect(appStore.get()).toMatchObject({ search: null, searching: false });
});

test('a new name for a product or a box shows in the answer, which stays up to date', async () => {
  await findBoxes();
  const { draft, boxes } = appStore.get();
  setDraft(changeLine(draft, draft.lines[1].id, { name: 'Renamed' }));
  setBoxes(boxes.map((box) => (box.id === 'example-C-6440' ? { ...box, name: 'BIG', price: 5 } : box)));
  expect(appStore.get().search).toMatchObject({ order: { products: [{}, { name: 'Renamed' }, {}, {}] }, results: [{ box: { name: 'BIG', price: 5 } }, {}, {}, {}, {}] });
  expect(isOutOfDate(appStore.get())).toBe(false);
});

describe('two tabs', () => {
  test('a setting written by one is not erased by the other', () => {
    saveSettings({ company: 'Kraft & Co', email: 'x@y.ch' }); // the other tab
    updateSettings({ language: 'fr' });
    expect(loadSettings()).toMatchObject({ company: 'Kraft & Co', email: 'x@y.ch', language: 'fr' });
  });
  test('the sender and the money follow, the language does not', () => {
    const stop = followOtherTabs();
    saveSettings({ company: 'Kraft & Co', currency: 'EUR', language: 'fr' });
    window.dispatchEvent(new StorageEvent('storage', { key: SETTINGS_KEY }));
    expect(appStore.get().settings).toMatchObject({ company: 'Kraft & Co', currency: 'EUR', language: 'en' });
    stop();
  });
});

test('what the browser refused to keep stays said, even when something else goes through', () => {
  noteSaved('offers', false);
  updateSettings({ company: 'Kraft & Co' });
  expect(canSave()).toBe(false);
  noteSaved('offers', true);
  expect(canSave()).toBe(true);
});
