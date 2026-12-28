import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { checkDraft, exampleDraft } from '../../domain/order.ts';
import type { Order, OrderProduct } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { toUnits } from '../../packing/units.ts';
import { PackingView } from './PackingView.tsx';

// These tests run without 3D: the steps, the words and the views from above must be enough.
const cm = (value: number) => toUnits(value, 'cm');
const size = (length: number, width: number, height: number) => ({ length: cm(length), width: cm(width), height: cm(height) });
const product = (name: string, length: number, width: number, height: number, quantity: number, upright = false): OrderProduct => ({ name, ...size(length, width, height), quantity, upright });
const example = checkDraft(exampleDraft('cm')).order as Order;

const open = async (order: Order, box = size(60, 40, 40), language: 'en' | 'fr' = 'en') => {
  render(<LanguageProvider value={language}><PackingView order={order} size={box} boxName="C-6440" unit="cm" margin={0} /></LanguageProvider>);
  await screen.findByRole('heading', { level: 1 });
  return userEvent.setup();
};
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const click = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('button', { name }));
const left = () => within(screen.getByRole('heading', { name: /Still to pack|Reste à emballer/ }).parentElement as HTMLElement).getAllByRole('listitem').map((item) => item.textContent);

test('from the first step to the last, and what is left goes down to nothing', async () => {
  const user = await open(example);
  expect(title()).toBe('Step 1 of 4');
  expect(screen.getByRole('button', { name: 'Previous step' })).toHaveProperty('disabled', true);
  expect(left()[0]).toBe('4 × Valve body30 × 20 × 20 cm');
  await click(user, 'Next');
  expect(title()).toBe('Step 2 of 4');
  expect(left()[0]).toBe('0 × Valve body30 × 20 × 20 cm');
  for (let i = 0; i < 3; i++) await click(user, 'Next');
  expect(title()).toBe('All packed');
  expect(left().every((text) => text?.startsWith('0 ×'))).toBe(true);
  expect(screen.getAllByText(/17 items in the box\. Fill the gaps, then close the box\./).length).toBeGreaterThan(0);
  await click(user, 'Start again');
  expect(title()).toBe('Step 1 of 4');
});

test('the arrow keys turn the pages, except in a field, which has its own use for them', async () => {
  const user = await open(example);
  await user.keyboard('{ArrowRight}{ArrowRight}');
  expect(title()).toBe('Step 3 of 4');
  await user.keyboard('{ArrowLeft}');
  expect(title()).toBe('Step 2 of 4');
  // A browser moves the slider by itself: the page must not move it a second time.
  screen.getByRole('slider').focus();
  await user.keyboard('{ArrowRight}');
  expect(title()).toBe('Step 2 of 4');
});

test('the bar is cut into steps as long as one can tell them apart', async () => {
  const cells = async (width: number, products: number) => {
    vi.stubGlobal('matchMedia', (query: string) => {
      const [, limit, pixels] = /\((min|max)-width: (\d+)px\)/.exec(query) ?? [];
      return { matches: limit === 'min' ? width >= Number(pixels) : width <= Number(pixels), addEventListener: () => {}, removeEventListener: () => {} };
    });
    await open({ products: Array.from({ length: products }, (_, i) => product(`Kit ${i}`, 10, 10, 10, 1)), shipments: 1 });
    const count = screen.getByRole('slider').previousElementSibling?.children.length;
    cleanup();
    return count;
  };
  expect([await cells(1366, 12), await cells(820, 12), await cells(390, 8), await cells(320, 8), await cells(320, 4)]).toEqual([12, 1, 8, 1, 4]);
  vi.unstubAllGlobals();
});

test('several boxes: each its own steps, those alike shown once', async () => {
  const user = await open({ products: [product('Cube', 15, 15, 15, 20)], shipments: 3 }, size(30, 30, 30), 'fr');
  expect(title()).toBe('Boîtes 1 à 2 sur 3, toutes pareilles, étape 1 sur 2');
  expect(screen.getByText('Pareil pour chacun des 3 envois.')).toBeTruthy();
  expect(screen.getByText(/^Étape 1 sur 2\u00a0: 4 × Cube/, { normalizer: (text) => text })).toBeTruthy();
  await click(user, 'Suivant');
  await click(user, 'Suivant');
  await click(user, 'Boîte suivante');
  expect(title()).toBe('Boîte 3 sur 3, étape 1 sur 1');
  await click(user, 'Boîtes 1 à 2');
  expect(title()).toBe('Boîtes 1 à 2 sur 3, toutes pareilles, étape 1 sur 2');
});

test('the last step speaks of the box on the screen, not of the average', async () => {
  // Two boxes, the first one full and the second one at an eighth: 56% on average.
  const user = await open({ products: [product('Cube', 15, 15, 15, 9)], shipments: 1 }, size(30, 30, 30));
  await click(user, 'Next');
  await click(user, 'Next');
  expect(screen.getByText('8 items in the box. Close the box.')).toBeTruthy();
  await click(user, 'Next box');
  await click(user, 'Next');
  expect(screen.getByText('1 item in the box. Fill the gaps, then close the box.')).toBeTruthy();
  expect(title()).toBe('Box 2 of 2: done');
});

test('from above, a piece that comes up from the layer below is not shown as empty room', async () => {
  // A tall piece beside two low ones, one on the other.
  await open({ products: [product('Tall', 20, 20, 20, 1, true), product('Low', 20, 20, 10, 2, true)], shipments: 1 }, size(40, 20, 20));
  const second = screen.getByRole('button', { name: /^Layer 2/ });
  expect(second.querySelectorAll('path[fill-opacity]')).toHaveLength(1);
  expect(screen.getByRole('button', { name: /^Layer 1/ }).querySelectorAll('path[fill-opacity]')).toHaveLength(0);
});

test('an order that does not go in the box says so', async () => {
  render(<LanguageProvider value="en"><PackingView order={example} size={size(10, 10, 10)} boxName="" unit="cm" margin={0} /></LanguageProvider>);
  expect(await screen.findByText('This order does not go in this box.')).toBeTruthy();
});
