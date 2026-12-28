import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { findBoxes, restart, setBoxes, setDraft, updateSettings } from '../../app/state.ts';
import type { Box, DraftLine } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { LabelScreen } from './LabelScreen.tsx';

const cubes = (name: string, side: number, quantity: number): DraftLine =>
  ({ id: name, name, length: String(side), width: String(side), height: String(side), quantity: String(quantity), upright: false });
const box = (length: number, width: number, height: number): Box =>
  ({ id: 'box', name: 'C-1', dimensions: { length, width, height }, unit: 'cm', visible: true });

/** The label of these products in this box. */
const labelOf = async (lines: DraftLine[], size: Box, shipments = '1') => {
  setBoxes([size]);
  setDraft({ unit: 'cm', shipments, lines });
  await findBoxes();
  render(<LanguageProvider value="en"><LabelScreen /></LanguageProvider>);
  return screen.findByRole('article', { name: 'Label' });
};

beforeEach(() => {
  window.location.hash = '#label';
  restart();
  updateSettings({ unit: 'cm' });
});

test('nothing but black and white: a label printer has no shades', async () => {
  // Every pattern, and enough products for the numbers.
  const label = await labelOf(['A', 'B', 'C', 'D', 'E', 'F'].map((name) => cubes(name, 10, 1)), box(30, 20, 10));
  expect(label.querySelectorAll('circle').length).toBeGreaterThan(6);
  const colors = [...label.querySelectorAll('svg *')].flatMap((shape) => [shape.getAttribute('fill'), shape.getAttribute('stroke')]);
  expect(colors.filter((color) => color && !/^(none|#000|#fff|url\(#bf-mono-.+\))$/.test(color))).toEqual([]);
});

test('each label counts the items of its own box, and says on how many boxes it goes', async () => {
  // 20 cubes, 8 in a box: two full boxes and one of 4, for each of the 3 shipments.
  const label = await labelOf([cubes('Cube', 15, 20)], box(30, 30, 30), '3');
  expect(within(label).getByText('Boxes 1 to 2 of 3')).toBeTruthy();
  expect(within(label).getByText('8 items')).toBeTruthy();
  expect(within(label).getByRole('row', { name: 'Cube, 15 × 15 × 15 cm 8 Any way up' })).toBeTruthy();
  expect(screen.getByText(/This label goes on 6 boxes/)).toBeTruthy();
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Label for' }), 'Box 3 of 3');
  expect(within(label).getByText('4 items')).toBeTruthy();
  expect(within(label).getByRole('row', { name: 'Cube, 15 × 15 × 15 cm 4 Any way up' })).toBeTruthy();
  expect(screen.getByText(/This label goes on 3 boxes/)).toBeTruthy();
});

test('too many items to draw: the label says so, and shows no empty box', async () => {
  const label = await labelOf([cubes('Dice', 1, 6000)], box(30, 20, 10));
  expect(within(label).getByText('Too many items to draw them one by one.')).toBeTruthy();
  expect(within(label).getByText('6,000 items')).toBeTruthy();
  expect(label.querySelector('polyline')).toBeNull();
});
