import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { keepOffer, offerStore, restartOffers } from '../../app/offerState.ts';
import { checkDraft, exampleDraft } from '../../domain/order.ts';
import type { Order } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import type { Offer } from '../../links/offerLink.ts';
import { toUnits } from '../../packing/units.ts';
import { OffersScreen } from './OffersScreen.tsx';
import { ReplyPage } from './ReplyPage.tsx';

const size = { length: toUnits(40, 'cm'), width: toUnits(30, 'cm'), height: toUnits(30, 'cm') };
const offer: Offer = {
  reference: '261226-1', date: '2026-12-26', validUntil: '', language: 'en', unit: 'cm', company: '', email: '', client: 'Zoé', note: '', currency: 'CHF',
  vat: 'excluded', margin: 0, order: checkDraft(exampleDraft('cm')).order as Order, choices: [{ ...size, name: 'C-4330', price: 1.6, boxes: 3, fill: 0.83 }],
};
const reply = { ...size, reference: '261226-1', client: 'Zoé', date: '2027-01-02', unit: 'cm' as const, name: 'C-4330', boxes: 3, currency: 'CHF' as const, price: 1.6, vat: 'excluded' as const };
const savedReply = () => offerStore.get().offers[0].reply;

beforeEach(() => {
  restartOffers();
  keepOffer(offer);
});

test('an answer that matches the offer is kept by itself', () => {
  render(<ReplyPage reply={reply} />);
  expect(screen.getByText(/This is what you offered on 26.December 2026\. The answer is in My offers\./)).toBeTruthy();
  expect(savedReply()).toEqual(reply);
});

test('a changed price is shown, and nothing is kept until the seller says so', async () => {
  render(<ReplyPage reply={{ ...reply, price: 0.16 }} />);
  expect(screen.getByText(/You sent CHF.1\.60 per box, the answer says CHF.0\.16\./)).toBeTruthy();
  expect(savedReply()).toBeUndefined();
  await userEvent.click(screen.getByRole('button', { name: 'Keep this answer' }));
  expect(savedReply()?.price).toBe(0.16);
  // The warning follows the answer into the list.
  cleanup();
  render(<LanguageProvider value="en"><OffersScreen /></LanguageProvider>);
  expect(screen.getByText(/You sent CHF.1\.60 per box, the answer says CHF.0\.16\./)).toBeTruthy();
});

test('a second answer never replaces the first by itself', () => {
  render(<ReplyPage reply={reply} />);
  cleanup();
  render(<ReplyPage reply={{ ...reply, date: '2027-01-04' }} />);
  expect(screen.getByText(/another answer is already kept/)).toBeTruthy();
  expect(savedReply()?.date).toBe('2027-01-02');
});

test('a second answer that differs says that it would replace the first', () => {
  render(<ReplyPage reply={reply} />);
  cleanup();
  render(<ReplyPage reply={{ ...reply, price: 0.16 }} />);
  expect(screen.getByText(/the answer says CHF.0\.16\. .*another answer is already kept/)).toBeTruthy();
});

test('the same price with VAT is another price', () => {
  render(<ReplyPage reply={{ ...reply, vat: 'included' }} />);
  expect(screen.getByText(/Careful, check this answer\. Your offer and the answer do not say the same thing about VAT\./)).toBeTruthy();
  expect(savedReply()).toBeUndefined();
  expect(screen.getByText(/^CHF.4\.80 VAT included$/)).toBeTruthy();
});

test('an answer to an unknown offer says that nothing could be checked', () => {
  render(<ReplyPage reply={{ ...reply, reference: 'other' }} />);
  expect(screen.getByText(/could not be checked/)).toBeTruthy();
});
