import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { appStore, findBoxes, gapOf, newOrder, restart, setBoxes, setDraft, updateSettings } from '../../app/state.ts';
import { exampleDraft } from '../../domain/order.ts';
import type { Box, DraftLine } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { toUnits } from '../../packing/units.ts';
import { BoxesScreen } from '../boxes/BoxesScreen.tsx';
import { BoxScreen } from './BoxScreen.tsx';

const show = (language: 'en' | 'fr' = 'en') => render(<LanguageProvider value={language}><BoxScreen /></LanguageProvider>);
const line = (name: string, length: number, width: number, height: number, quantity: number, upright = false): DraftLine =>
  ({ id: name, name, length: String(length), width: String(width), height: String(height), quantity: String(quantity), upright });
const order = (lines: DraftLine[], shipments = '1') => setDraft({ unit: 'cm', shipments, lines });
const box = (length: number, width: number, height: number, price?: number): Box =>
  ({ id: `${length}-${width}-${height}`, name: `B${length}`, dimensions: { length, width, height }, unit: 'cm', visible: true, price });
/** The button of a box in the list, by the size written on it. */
const boxButton = (mark: string) => within(screen.getByRole('region')).getAllByRole('button').find((button) => button.textContent?.startsWith(mark)) as HTMLElement;
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const works = () => within(screen.getByRole('region', { name: 'Boxes that work' })).getAllByRole('button').map((button) => button.textContent);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '#box';
  restart();
  updateSettings({ unit: 'cm', language: 'en' });
  setDraft(exampleDraft('cm'));
});

test('the answer: the box, how full it is, and which way up each product lies', async () => {
  await findBoxes();
  show();
  expect(title()).toBe('60×40×40');
  expect(screen.getByText('One box holds all 17 items, 94% full.')).toBeTruthy();
  const row = await screen.findByRole('row', { name: /Hose kit 40 × 10 × 10 3 Flat/ });
  expect(row).toBeTruthy();
  expect(works()[0]).toContain('1 box, 94% full');
  expect(works()).toHaveLength(5);
});

test('another box, box by box, and the price of the whole', async () => {
  await findBoxes();
  show('fr');
  await userEvent.click(boxButton('40×30×30'));
  expect(title()).toBe('40×30×30');
  expect(screen.getByText(/Trois boîtes contiennent les 17.articles, remplies à 83.%\./)).toBeTruthy();
  const choice = await screen.findByRole('combobox', { name: 'Boîte à regarder' });
  const total = async () => {
    const cells = screen.getAllByRole('row').slice(1).map((row) => Number(within(row).getAllByRole('cell')[1].textContent));
    return cells.reduce((a, b) => a + b, 0);
  };
  const counts: number[] = [];
  for (const option of within(choice).getAllByRole('option')) {
    await userEvent.selectOptions(choice, option);
    counts.push(await total());
  }
  expect(counts.reduce((a, b) => a + b, 0)).toBe(17);
  // Three boxes at 1.60
  expect(boxButton('40×30×30').textContent).toMatch(/3.boîtes, remplies à 83.%C-4330CHF.4\.80/);
});

test('sorted by total price, not by the price of one box', async () => {
  setBoxes([box(60, 40, 40, 3), box(60, 50, 40, 9), box(40, 30, 30, 1.1), box(40, 40, 30)]);
  await findBoxes();
  show();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'price');
  // 1 × 3.00, 3 × 1.10, 1 × 9.00, then the one without a price.
  expect(works().map((text) => text?.slice(0, 8))).toEqual(['60×40×40', '40×30×30', '60×50×40', '40×40×30']);
  expect(title()).toBe('60×40×40');
});

test('a box mostly empty: says which one would take less room, and shows it', async () => {
  order([line('Cube', 15, 15, 15, 8)]);
  setBoxes([box(80, 60, 60), box(30, 30, 15), box(200, 100, 100)]);
  await findBoxes();
  show();
  // One 80×60×60, 9% full, against two 30×30×15.
  expect(screen.getByText(/One box holds all 8 items, 9% full\./)).toBeTruthy();
  expect(screen.getByText(/2 boxes of 30×30×15 would take 91% less room\./)).toBeTruthy();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'room');
  expect(works()[0]).toContain('30×30×15');
  await userEvent.click(screen.getByRole('button', { name: 'See it' }));
  expect(title()).toBe('30×30×15');
  expect(screen.queryByText(/less room\./)).toBeNull();
});

test('several shipments: boxes for one, and for all', async () => {
  order([line('Cube', 15, 15, 15, 8)], '300');
  setBoxes([box(30, 30, 30)]);
  await findBoxes();
  show();
  expect(screen.getByText('One box per shipment, 300 boxes in all. 100% full.')).toBeTruthy();
});

test('a tight fit is told in the unit of the page', async () => {
  order([line('Plate', 29.8, 19, 9, 1)]);
  setBoxes([box(30, 20, 10)]);
  await findBoxes();
  show();
  expect(await screen.findByText(/Only 2.mm to spare on one side\. Boxes are made to within 3 mm/)).toBeTruthy();
});

test('a change in the order: the answer says it is old, and can be renewed', async () => {
  await findBoxes();
  show();
  order([line('Cube', 15, 15, 15, 8)]);
  await userEvent.click(await screen.findByRole('button', { name: 'Find my box again' }));
  expect(await screen.findByText(/hold all 8 items|One box holds all 8 items/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Find my box again' })).toBeNull();
});

describe('no box fits', () => {
  test('too long: the product, its side, the room there is, and a box to add', async () => {
    order([line('Drain pipe', 12, 120, 12, 2), line('Valve body', 30, 20, 20, 4)]);
    await findBoxes();
    show();
    expect(title()).toBe('Too long');
    expect(screen.getByText(/Drain pipe has a side of 120.cm\. Your 80×60×40, the box that comes closest, leaves 80.cm for it\./)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Add a box' }));
    expect(window.location.hash).toBe('#boxes');
    // The form of My boxes starts from the size that was missing.
    cleanup();
    render(<LanguageProvider value="en"><BoxesScreen /></LanguageProvider>);
    expect((screen.getByLabelText(/^Length/) as HTMLInputElement).value).toBe('120');
    expect((screen.getByLabelText(/^Width/) as HTMLInputElement).value).toBe('20');
    // Once it is saved, the answer is one click away.
    expect(screen.queryByRole('button', { name: 'Find my box again' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Save this box' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Find my box again' }));
    await vi.waitFor(() => expect(window.location.hash).toBe('#box'));
    expect(appStore.get().search?.results[0].box.dimensions.length).toBe(120);
  });

  test('too tall: letting it lie down finds a box', async () => {
    order([line('', 1, 1, 1, 1), line('Bottle', 10, 10, 60, 1, true)]);
    await findBoxes();
    show();
    expect(title()).toBe('Too tall');
    await userEvent.click(screen.getByRole('button', { name: 'Allow it' }));
    expect(await screen.findByText(/One box holds all 2 items/)).toBeTruthy();
    expect(appStore.get().draft.lines.map(({ upright }) => upright)).toEqual([false, false]);
  });

  test('too tight: removing the gap finds a box', async () => {
    updateSettings({ margin: toUnits(1, 'cm') });
    order([line('Panel', 80, 60, 40, 1)]);
    await findBoxes();
    show();
    expect(title()).toBe('Too tight');
    await userEvent.click(screen.getByRole('button', { name: 'Remove the gap' }));
    expect(await screen.findByText(/One box holds your item, 100% full/)).toBeTruthy();
    // For this order only: the next ones have the usual gap again.
    expect([gapOf(appStore.get()), appStore.get().settings.margin]).toEqual([0, toUnits(1, 'cm')]);
  });

  test('each product has a box, but none takes them all', async () => {
    order([line('Tube', 15, 15, 85, 1), line('Plate', 55, 55, 8, 1)]);
    setBoxes([box(20, 20, 90), box(60, 60, 10)]);
    await findBoxes();
    show();
    expect(title()).toBe('Not together');
    expect(screen.getByRole('img', { name: 'The products of the order' })).toBeTruthy();
  });

  test('several products stopped for different reasons are all named', async () => {
    order([line('Pipe', 120, 5, 5, 1), line('Rod', 130, 5, 5, 1), line('Bottle', 10, 10, 60, 1, true)]);
    await findBoxes();
    show();
    expect(screen.getByText('Same thing for: Rod.')).toBeTruthy();
    expect(screen.getByText(/Bottle must stay upright and is 60.cm tall\. Your tallest box leaves 40.cm\./)).toBeTruthy();
  });
});

test('nothing searched yet, or no box in use: says where to go', async () => {
  newOrder();
  show();
  expect(title()).toBe('No box yet');
  cleanup();
  setDraft(exampleDraft('cm'));
  setBoxes(appStore.get().boxes.map((b) => ({ ...b, visible: false })));
  await findBoxes();
  show();
  expect(title()).toBe('No box in use');
  expect(screen.getByRole('link', { name: 'Open My boxes' }).getAttribute('href')).toBe('#boxes');
  // A box is switched on again: the answer is one click away.
  setBoxes(appStore.get().boxes.map((b) => ({ ...b, visible: true })));
  await userEvent.click(await screen.findByRole('button', { name: 'Find my box again' }));
  await vi.waitFor(() => expect(title()).toBe('60×40×40'));
});
