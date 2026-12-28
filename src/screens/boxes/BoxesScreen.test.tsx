import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { suggestBox } from '../../app/boxesState.ts';
import { appStore, newOrder, restart, updateSettings, useApp } from '../../app/state.ts';
import type { Box, Language, Search } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { toUnits } from '../../packing/units.ts';
import { dismiss, useToasts } from '../../ui/toast.ts';
import { Toasts } from '../../ui/Toasts.tsx';
import { BoxesScreen } from './BoxesScreen.tsx';

const App = () => (
  <LanguageProvider value={useApp((state) => state.settings.language)}>
    <BoxesScreen />
    <Toasts />
  </LanguageProvider>
);

const box = (id: string, price?: number): Box => ({ id, name: id, dimensions: { length: 60, width: 40, height: 40 }, unit: 'cm', visible: true, ...(price ? { price } : {}) });
const boxes = () => appStore.get().boxes;
const open = (list?: Box[], language: Language = 'en') => {
  if (list) localStorage.setItem('killian_box_database', JSON.stringify(list));
  localStorage.setItem('killian_preferred_unit', 'cm');
  localStorage.setItem('killian_settings', JSON.stringify({ language }));
  restart();
  render(<App />);
  return userEvent.setup();
};
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const button = (name: string) => screen.getByRole('button', { name });
const title = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  renderHook(useToasts).result.current.forEach(({ id }) => dismiss(id)); // those of the test before
});

afterEach(() => void vi.unstubAllGlobals());

test('the title says how many are in use, and agrees with the number', () => {
  open([{ ...box('A'), visible: false }]);
  expect(title()).toBe('0 of 1 box in use');
  act(() => updateSettings({ language: 'fr' }));
  expect(title()).toBe('0 sur 1\u00a0boîte à utiliser');
});

test('boxes deleted in a row leave one message, which brings them all back', async () => {
  const list = [...'ABCDE'].map((id) => box(id));
  const user = open(list);
  for (const id of 'BCAD') {
    await user.click(button(`Edit the 60×40×40 (${id})`));
    await user.click(button('Delete this box'));
  }
  expect(boxes().map(({ id }) => id)).toEqual(['E']);
  expect(screen.getByText('4 boxes are deleted.')).toBeTruthy();
  await user.click(button('Undo'));
  expect(boxes()).toEqual(list);
  await user.click(button('Edit the 60×40×40 (B)'));
  await user.click(button('Delete this box'));
  expect(screen.getByText('The 60×40×40 (B) is deleted.')).toBeTruthy();
});

test('what is not a price does not wipe the price', async () => {
  const user = open([box('A', 2.5)]);
  const price = field('Price, 60×40×40 (A)');
  await user.clear(price);
  // "3" was a price for a moment: what counts is the one from before.
  await user.type(price, '3,x');
  expect(screen.getByText('Not a price: 2.50 still counts')).toBeTruthy();
  expect(boxes()[0].price).toBe(2.5);
  await user.clear(price);
  await user.type(price, '3.90 €');
  expect(boxes()[0].price).toBe(2.5);
});

test('changing the price or the name of a box leaves its size alone, to the last decimal', async () => {
  const exact = { length: 12.125, width: 9.5, height: 3.9375 };
  const user = open([{ ...box('A'), dimensions: exact, unit: 'in' }]);
  await user.click(screen.getByRole('button', { name: /^Edit the/ }));
  expect(field('Length').value).toBe('30.8'); // 30.7975, shown in centimetres
  await user.type(field('Price in CHF'), '4.20');
  await user.click(button('Save the changes'));
  expect(boxes()[0]).toMatchObject({ dimensions: exact, unit: 'in', price: 4.2 });
  // One side changed: it is as typed, the others keep their value.
  await user.click(screen.getByRole('button', { name: /^Edit the/ }));
  await user.clear(field('Height'));
  await user.type(field('Height'), '11');
  await user.click(button('Save the changes'));
  expect(boxes()[0]).toMatchObject({ unit: 'cm', dimensions: { height: 11 } });
  expect(boxes()[0].dimensions.length).toBeCloseTo(30.7975, 6);
  expect(boxes()[0].dimensions.width).toBeCloseTo(24.13, 6);
});

test('an impossible size is still marked when nobody touched it', async () => {
  const user = open([{ ...box('A'), dimensions: { length: 40000, width: 30000, height: 40 } }]);
  await user.click(screen.getByRole('button', { name: /^Edit the/ }));
  await user.clear(field('Length'));
  await user.type(field('Length'), '400');
  await user.click(button('Save the changes'));
  expect(screen.getByText('Enter the width.')).toBeTruthy();
  expect(boxes()[0].dimensions.length).toBe(40000);
});

test('an undo while the box is open again: what is saved is what the form shows', async () => {
  const user = open([box('A')]);
  const edit = () => user.click(screen.getByRole('button', { name: /^Edit the/ }));
  await edit();
  await user.clear(field('Length'));
  await user.type(field('Length'), '50');
  await user.click(button('Save the changes'));
  await edit();
  await user.click(button('Undo'));
  expect(boxes()[0].dimensions.length).toBe(60);
  expect(field('Length').value).toBe('50');
  await user.click(button('Save the changes'));
  expect(boxes()[0].dimensions.length).toBe(50);
});

test('a message can be sent away without undoing anything', async () => {
  const user = open([box('A'), box('B')]);
  await user.click(button('Edit the 60×40×40 (A)'));
  await user.click(button('Delete this box'));
  await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Close' }));
  expect(screen.queryByText('The 60×40×40 (A) is deleted.')).toBeNull();
  expect(boxes().map(({ id }) => id)).toEqual(['B']);
});

test('a browser that refuses to save is said', () => {
  open([box('A', 2)]);
  const notSaved = () => screen.queryByText(/This browser refuses to save/);
  expect(notSaved()).toBeNull();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {
    throw new Error('Full.');
  } });
  fireEvent.click(screen.getByRole('switch', { name: 'Use the 60×40×40 (A)' }));
  expect(notSaved()).not.toBeNull();
  vi.unstubAllGlobals();
  fireEvent.click(screen.getByRole('switch', { name: 'Use the 60×40×40 (A)' }));
  expect(notSaved()).toBeNull();
});

test('marking the prices with VAT says that the figures are the same, when there are prices', async () => {
  const user = open([box('A')]);
  const vat = () => screen.getByRole('combobox', { name: 'Tax' });
  await user.selectOptions(vat(), 'included');
  expect(screen.queryByText(/The figures did not change/)).toBeNull();
  fireEvent.change(field('Price, 60×40×40 (A)'), { target: { value: '2' } });
  await user.selectOptions(vat(), 'excluded');
  expect(screen.getByText('Prices are now without VAT. The figures did not change: check them.')).toBeTruthy();
});

test('the size one order needed fills the form, and is gone with the next order', () => {
  open([box('A')]);
  const side = toUnits(120, 'cm');
  const noBox = (key: string) => appStore.set({ search: { key, results: [], order: { products: [], shipments: 1 } } as unknown as Search });
  act(() => {
    noBox('one order');
    suggestBox({ length: side, width: side, height: side });
  });
  expect(field('Length').value).toBe('120');
  act(() => noBox('another one')); // no box for that one either, and nothing was asked
  expect(field('Length').value).toBe('');
  act(() => noBox('one order'));
  act(newOrder);
  expect(field('Length').value).toBe('');
});

test('three sizes pasted in the unit of the fields come without it', () => {
  open();
  fireEvent.paste(field('Length'), { clipboardData: { getData: () => '60 x 40 x 30 cm' } });
  expect(['Length', 'Width', 'Height'].map((name) => field(name).value)).toEqual(['60', '40', '30']);
});

describe('importing a list', () => {
  const start = async (list?: Box[], language?: Language) => {
    const user = open(list, language);
    await user.click(button(language === 'fr' ? 'Importer' : 'Import'));
    const dialog = within(screen.getByRole('dialog'));
    const choose = (file: File) => fireEvent.change(document.querySelector('dialog input[type=file]') as HTMLInputElement, { target: { files: [file] } });
    return { user, dialog, choose, paste: (text: string) => fireEvent.change(dialog.getByRole('textbox'), { target: { value: text } }) };
  };
  const euros = 'Name;Length (cm);Width (cm);Height (cm);Unit price incl. VAT (EUR)\nNew;30;20;20;2.00';

  test('in another currency, the prices already there are said to keep their figures, before and after', async () => {
    const { user, dialog, paste } = await start([box('A', 1.65), box('B', 3.4), box('C')]);
    paste(euros);
    const kept = /The 2 prices already in your list keep their figures: check them\./;
    expect(dialog.getByText(kept)).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: 'Add this box' }));
    expect(screen.getByText(kept).textContent).toContain('One box imported.');
    await user.click(button('Undo'));
    expect(appStore.get().settings).toMatchObject({ currency: 'CHF', vat: 'excluded' });
  });
  test('one price only, in French; none in the same currency', async () => {
    const { dialog, paste } = await start([box('A', 1.65)], 'fr');
    paste(euros);
    expect(dialog.getByText(/1 prix déjà dans votre liste garde son chiffre : vérifiez-le\./)).toBeTruthy();
    paste(euros.replace('incl. VAT (EUR)', 'CHF'));
    expect(dialog.queryByText(/déjà dans votre liste/)).toBeNull();
  });

  test('a file whose prices cannot be read changes the currency of nothing', async () => {
    const { user, dialog, paste } = await start([box('A', 1.65)]);
    paste('Name;Length (cm);Width (cm);Height (cm);Unit price (EUR)\nA;60;40;40;0.00');
    expect(dialog.getByText(/price not read: 0\.00/)).toBeTruthy();
    expect(dialog.queryByText(/The prices are in EUR/)).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Add this box' }));
    expect(appStore.get().settings.currency).toBe('CHF');
    expect(boxes()[0].price).toBe(1.65);
  });

  test('what is wrong with a file is said, takes its preview away, and leaves with it', async () => {
    const { dialog, choose, paste } = await start();
    choose(new File([euros], 'boxes.csv'));
    expect(await dialog.findByRole('button', { name: 'Add this box' })).toBeTruthy();
    choose(new File(['x'.repeat(3_000_001)], 'big.csv'));
    expect(await dialog.findByText('This file is too big for a list of boxes.')).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'Add this box' })).toBeNull();
    paste(euros);
    expect(dialog.queryByText(/too big/)).toBeNull();
    const locked = Object.assign(new File(['x'], 'locked.csv'), { arrayBuffer: () => Promise.reject(new Error('No access.')) });
    choose(locked);
    expect(await dialog.findByText('This file could not be read.')).toBeTruthy();
    choose(new File([''], 'empty.csv'));
    expect(await dialog.findByText('There is no box in there.')).toBeTruthy();
  });
});

test('a copy that cannot be read is said', async () => {
  open();
  const locked = Object.assign(new File(['x'], 'copy.json'), { text: () => Promise.reject(new Error('No access.')) });
  fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [locked] } });
  expect(await screen.findByText('This file could not be read.')).toBeTruthy();
});
