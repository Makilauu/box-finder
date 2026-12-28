import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { checkDraft, exampleDraft } from '../../domain/order.ts';
import type { Order } from '../../domain/types.ts';
import { open as openLink } from '../../links/envelope.ts';
import type { Offer, OfferChoice } from '../../links/offerLink.ts';
import { toUnits } from '../../packing/units.ts';
import { ClientPage } from './ClientPage.tsx';

const cm = (value: number) => toUnits(value, 'cm');
const choice = (length: number, width: number, height: number, boxes: number, fill: number, price: number | null): OfferChoice =>
  ({ length: cm(length), width: cm(width), height: cm(height), name: `C-${length}`, boxes, fill, price });
const offer: Offer = {
  reference: '261226-1', date: '2026-12-26', validUntil: '', language: 'en', unit: 'cm', company: 'Kraft & Co', email: 'sales@example.com', client: 'Zoé', note: 'Delivery on Monday',
  currency: 'CHF', vat: 'excluded', margin: 0, order: checkDraft(exampleDraft('cm')).order as Order,
  choices: [choice(60, 40, 40, 1, 0.94, 3.9), choice(40, 30, 30, 3, 0.83, 1.6)],
};
const show = (changes: Partial<Offer> = {}) => {
  render(<ClientPage offer={{ ...offer, ...changes }} />);
  return userEvent.setup();
};
const cards = () => screen.getAllByRole('article');
const answer = () => within(screen.getByRole('region', { name: /Your answer|Votre réponse/ }));

describe('what the client reads', () => {
  test('who it comes from, what each choice costs in all, and nothing chosen for them', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pick your box');
    expect(screen.getAllByText(/Kraft & Co/).length).toBeGreaterThan(0);
    expect(screen.getByText('Delivery on Monday')).toBeTruthy();
    // Three boxes at 1.60 must not look cheaper than one at 3.90.
    expect(cards().map((card) => card.querySelector('strong')?.textContent)).toEqual(['CHF\u00a03.90', 'CHF\u00a04.80']);
    expect(screen.getAllByRole('radio').some((radio) => (radio as HTMLInputElement).checked)).toBe(false);
    expect(answer().getByText('Choose a box and your answer writes itself here.')).toBeTruthy();
  });

  test('a French offer opens in French, and the client can switch', async () => {
    const user = show({ language: 'fr' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Choisissez votre boîte');
    expect(document.documentElement.lang).toBe('fr');
    await user.click(screen.getByRole('button', { name: /English/ }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Pick your box');
    expect(document.documentElement.lang).toBe('en');
  });

  test('no price: it says so, and never 0.00', () => {
    show({ choices: [choice(60, 40, 40, 1, 0.94, null)] });
    expect(cards()[0].textContent).toContain('Price on request');
    expect(document.body.textContent).not.toMatch(/0\.00/);
  });

  test('a single box: one says that it suits, there is nothing to choose', () => {
    show({ choices: [choice(60, 40, 40, 1, 0.94, 3.9)] });
    expect(screen.getByRole('radio', { name: 'This box suits us, 60×40×40 (C-60)' })).toBeTruthy();
    expect(answer().getByText('Say that this box suits you and your answer writes itself here.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/choose/i);
  });

  test('several shipments: the drawings say that they show one', async () => {
    show({ order: { ...offer.order, shipments: 150 } });
    expect(await screen.findAllByText('For one shipment.')).toHaveLength(2);
    expect(cards()[0].textContent).toContain('150 boxes');
  });

  test('the number of boxes promised wins over what the page works out today', async () => {
    show({ choices: [choice(40, 30, 30, 5, 0.5, 1.6)] });
    expect(await screen.findByText(/The drawing cannot be shown/)).toBeTruthy();
    expect(cards()[0].textContent).toContain('5 boxes');
  });
});

describe('the answer', () => {
  test('writes itself, with the number of boxes it takes, and opens again in the seller’s app', async () => {
    const user = show();
    await user.click(screen.getByRole('radio', { name: 'Choose this box, 40×30×30 (C-40)' }));
    expect(answer().getByText('We choose the 40×30×30 (C-40) box. Number of boxes: 3. Price: CHF 1.60 per box, CHF 4.80 in all, without VAT.')).toBeTruthy();
    const email = new URL(answer().getByRole('link', { name: /Send by email/ }).getAttribute('href') as string);
    expect(email.pathname).toBe('sales@example.com');
    expect(email.searchParams.get('subject')).toBe('Offer 261226-1: 40×30×30 box');
    const [, sealed] = /#(r1\S+)$/.exec(email.searchParams.get('body') as string) ?? [];
    expect(openLink(sealed)).toMatchObject({ kind: 'r' });
  });

  test('fewer boxes than needed: a warning, not a refusal', async () => {
    const user = show();
    await user.click(screen.getByRole('radio', { name: /40×30×30/ }));
    await user.click(answer().getByRole('button', { name: 'One box less' }));
    expect(answer().getByText('You need 3 to pack everything.')).toBeTruthy();
    expect(answer().getByText(/Number of boxes: 2\. Price: CHF.1\.60 per box, CHF.3\.20 in all/)).toBeTruthy();
    expect(answer().getByRole('link', { name: /Send by email/ })).toBeTruthy();
  });

  test('the number of boxes can be typed: empty for a moment, then what one wants', async () => {
    const user = show();
    await user.click(screen.getByRole('radio', { name: /60×40×40/ }));
    const field = answer().getByRole('textbox', { name: 'Number of boxes' }) as HTMLInputElement;
    await user.click(field);
    await user.clear(field);
    expect(field.value).toBe('');
    expect(answer().getByText(/Number of boxes: 1\./)).toBeTruthy(); // the last good one still counts
    await user.type(field, '13000');
    expect(answer().getByText(/Number of boxes: 13,000\. .*CHF.50,700\.00 in all/)).toBeTruthy();
    await user.clear(field);
    await user.tab();
    expect(field.value).toBe('13000');
  });

  test('the number asked for stays with its box, and a copy is no longer the answer once it changes', async () => {
    const user = show();
    const number = () => (answer().getByRole('textbox', { name: 'Number of boxes' }) as HTMLInputElement).value;
    await user.click(screen.getByRole('radio', { name: /40×30×30/ }));
    await user.click(answer().getByRole('button', { name: 'One box more' }));
    await user.click(answer().getByRole('button', { name: 'Copy the answer' }));
    expect(answer().getByRole('button', { name: 'Copied' })).toBeTruthy();
    await user.click(answer().getByRole('button', { name: 'One box more' }));
    expect(answer().queryByRole('button', { name: 'Copied' })).toBeNull();
    await user.click(screen.getByRole('radio', { name: /60×40×40/ }));
    expect(number()).toBe('1');
    await user.click(screen.getByRole('radio', { name: /40×30×30/ }));
    expect(number()).toBe('5');
  });

  test('several shipments: boxes for all of them', async () => {
    const user = show({ order: { ...offer.order, shipments: 10 } });
    await user.click(screen.getByRole('radio', { name: /40×30×30/ }));
    expect(answer().getByText(/Number of boxes: 30\. .*CHF.48\.00 in all/)).toBeTruthy();
  });

  test('copied or sent, in any order: the address of the seller stays in sight', async () => {
    const user = show();
    const help = () => answer().getByRole('status').textContent;
    const copy = () => user.click(answer().getByRole('button', { name: /Copy the answer|Copied/ }));
    const send = () => user.click(answer().getByRole('link', { name: /Send by email/ }));
    const copied = 'Copied. Paste it in an email to sales@example.com';
    const mailed = 'Nothing opened? Copy the answer and send it to sales@example.com';
    await user.click(screen.getByRole('radio', { name: /60×40×40/ }));
    expect(help()).toBe('An email opens, already written. All that is left is to send it.');
    // Here the link would lead the whole page away; in a browser it opens the mail program.
    answer().getByRole('link', { name: /Send by email/ }).addEventListener('click', (event) => event.preventDefault());
    await copy();
    expect(help()).toBe(copied);
    await send();
    expect(help()).toBe(mailed);
    await copy();
    expect(help()).toBe(copied);
  });

  test('a seller without an address: the client copies the answer', async () => {
    const user = show({ email: '' });
    await user.click(screen.getByRole('radio', { name: /60×40×40/ }));
    expect(answer().queryByRole('link', { name: /Send by email/ })).toBeNull();
    expect(answer().getByText('Copy the answer and send it to the person who gave you this link.')).toBeTruthy();
    await user.click(answer().getByRole('button', { name: 'Copy the answer' }));
    expect(answer().getByRole('status').textContent).toBe('Copied. Paste it in an email to the person who gave you this link');
  });

  test('an offer that is over cannot be chosen, and says whom to write to', () => {
    show({ validUntil: '2020-01-31' });
    expect(screen.getByText('This offer ended on 31 January 2020. Write to sales@example.com to get a new one.')).toBeTruthy();
    expect(screen.getAllByRole('radio').every((radio) => (radio as HTMLInputElement).disabled)).toBe(true);
    expect(screen.queryByRole('region', { name: 'Your answer' })).toBeNull();
  });
});
