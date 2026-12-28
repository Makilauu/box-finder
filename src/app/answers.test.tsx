import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LanguageProvider } from '../i18n/language.tsx';
import type * as Engine from '../packing/client.ts';
import { BoxScreen } from '../screens/box/BoxScreen.tsx';
import { OfferScreen } from '../screens/offer/OfferScreen.tsx';
import { LabelScreen } from '../screens/packing/LabelScreen.tsx';
import { PackingScreen } from '../screens/packing/PackingScreen.tsx';
import { appStore, findBoxes, restart, setDraft, updateSettings } from './state.ts';

/** The engine, which these tests can break. */
const broken = vi.hoisted(() => ({ search: false, steps: false, searches: 0 }));
vi.mock('../packing/client.ts', async (original) => {
  const real = await original<typeof Engine>();
  return {
    ...real,
    rank: (...asked: Parameters<typeof real.rank>) => {
      broken.searches++;
      return broken.search ? Promise.reject(new Error('The engine stopped.')) : real.rank(...asked);
    },
    plan: (...asked: Parameters<typeof real.plan>) => (broken.steps ? Promise.reject(new Error('The engine stopped.')) : real.plan(...asked)),
  };
});

const show = (Screen: ComponentType) => render(<LanguageProvider value="en"><Screen /></LanguageProvider>);
const press = async (name: string) => userEvent.setup().click(screen.getByRole('button', { name }));
const moreItems = () => {
  const { draft } = appStore.get();
  setDraft({ ...draft, lines: draft.lines.map((line, i) => (i === 3 ? { ...line, quantity: '5' } : line)) });
};
const SCREENS: [string, ComponentType][] = [['#box', BoxScreen], ['#packing', PackingScreen], ['#label', LabelScreen], ['#offer', OfferScreen]];

beforeEach(() => {
  Object.assign(broken, { search: false, steps: false, searches: 0 });
  window.location.hash = '';
  restart();
  updateSettings({ unit: 'cm' });
});

describe.each(SCREENS)('%s', (hash, Screen) => {
  beforeEach(() => {
    window.location.hash = hash;
  });

  test('a calculation that failed is said, and can be tried again', async () => {
    broken.search = true;
    await findBoxes();
    show(Screen);
    expect(screen.getByText(/The calculation stopped before the end/)).toBeTruthy();
    broken.search = false;
    await press('Try again');
    expect(screen.queryByText(/The calculation stopped before the end/)).toBeNull();
    await waitFor(() => expect(document.body.textContent).toContain('60×40×40'));
  });

  test('an answer out of date is said, and so is the failure to work it out again', async () => {
    await findBoxes();
    moreItems();
    show(Screen);
    expect(await screen.findByText(/Your order or your boxes have changed/)).toBeTruthy();
    broken.search = true;
    await press('Find my box again');
    expect(await screen.findByText(/The calculation stopped before the end/)).toBeTruthy();
    expect(broken.searches).toBe(2);
  });
});

test('one press starts one calculation, and the button says that it is working', async () => {
  await findBoxes();
  moreItems();
  window.location.hash = '#packing';
  show(PackingScreen);
  const user = userEvent.setup();
  act(() => appStore.set({ searching: true }));
  await user.click(screen.getByRole('button', { name: 'One moment…' }));
  expect(broken.searches).toBe(1);
});

test('steps that could not be worked out are not mistaken for an order that does not go in', async () => {
  broken.steps = true;
  await findBoxes();
  for (const Screen of [PackingScreen, LabelScreen, BoxScreen]) {
    show(Screen);
    expect(await screen.findByText(/The steps could not be worked out/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeTruthy();
    expect(screen.queryByText(/does not go in this box|Find a box first/)).toBeNull();
    cleanup();
  }
});
