import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { attachReply, keepOffer, offerStore, restartOffers } from '../../app/offerState.ts';
import { appStore, restart, setDraft } from '../../app/state.ts';
import { checkDraft, exampleDraft } from '../../domain/order.ts';
import type { Order } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import type { Offer } from '../../links/offerLink.ts';
import { toUnits } from '../../packing/units.ts';
import { Toasts } from '../../ui/Toasts.tsx';
import { OffersScreen } from './OffersScreen.tsx';

const size = { length: toUnits(40, 'cm'), width: toUnits(30, 'cm'), height: toUnits(30, 'cm') };
const offer: Offer = {
  reference: '261226-1', date: '2026-12-26', validUntil: '', language: 'en', unit: 'cm', company: '', email: '', client: 'Anna', note: '', currency: 'CHF',
  vat: 'excluded', margin: 0, order: checkDraft(exampleDraft('cm')).order as Order, choices: [{ ...size, name: 'C-4330', price: 1.6, boxes: 3, fill: 0.83 }],
};
const open = () => {
  window.location.hash = '#offers';
  render(<LanguageProvider value="en"><OffersScreen /><Toasts /></LanguageProvider>);
  return userEvent.setup();
};
const cards = (client: string) => screen.getAllByRole('heading', { level: 2, name: client }).map((title) => title.closest('section') as HTMLElement);
const card = (client: string) => within(cards(client)[0]);

beforeEach(() => {
  localStorage.setItem('killian_preferred_unit', 'cm');
  restart();
  restartOffers();
  keepOffer(offer);
  keepOffer({ ...offer, reference: '261226-2', client: 'Bruno' });
});

test('only the offer whose link is in the clipboard says "Copied"', async () => {
  const user = open();
  await user.click(card('Anna').getByRole('button', { name: 'Copy the link, 261226-1' }));
  expect(card('Anna').getByText('Copied')).toBeTruthy();
  await user.click(card('Bruno').getByRole('button', { name: 'Copy the link, 261226-2' }));
  expect(screen.getAllByText('Copied')).toHaveLength(1);
  expect(card('Bruno').getByText('Copied')).toBeTruthy();
});

test('"Change it" pressed twice opens the offer once, and the way back is to the order that was typed', async () => {
  const { draft } = appStore.get();
  setDraft({ ...draft, lines: [{ ...draft.lines[0], name: 'Lamp' }] });
  const user = open();
  const change = card('Anna').getByRole('button', { name: 'Change it, 261226-1' });
  fireEvent.click(change);
  expect(change.textContent).toBe('One moment…');
  fireEvent.click(change);
  fireEvent.click(card('Bruno').getByRole('button', { name: 'Change it, 261226-2' }));
  await expect.poll(() => window.location.hash).toBe('#offer');
  expect(offerStore.get().form?.client).toBe('Anna');
  expect(screen.getAllByText(/Your client keeps the old version until you send this one again\./)).toHaveLength(1);
  expect(screen.getByText(/The order you were typing is put aside/)).toBeTruthy();
  expect(screen.queryByText(/no longer among the boxes you use/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(appStore.get().draft.lines.map(({ name }) => name)).toEqual(['Lamp']);
});

test('an older version says so on its card, with or without an answer, and the newer one says nothing', () => {
  const [, anna] = offerStore.get().offers;
  attachReply(anna.id, { ...size, reference: '261226-1', client: 'Anna', date: '2026-12-27', unit: 'cm', name: 'C-4330', boxes: 3, currency: 'CHF', price: 1.6, vat: 'excluded' });
  open();
  expect(screen.queryByText(/another version/)).toBeNull();
  act(() => void keepOffer({ ...offer, choices: [{ ...offer.choices[0], price: 2.95 }] }));
  const [newer, older] = cards('Anna').map(({ textContent }) => textContent);
  expect(newer).toMatch(/8\.85/);
  expect(newer).not.toMatch(/another version/);
  expect(older).toMatch(/You have sent another version of this offer since\..*Answer of/);
});
