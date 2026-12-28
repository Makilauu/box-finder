import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { offerStore, restartOffers } from '../../app/offerState.ts';
import { findBoxes, restart, updateSettings, useApp } from '../../app/state.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { Toasts } from '../../ui/Toasts.tsx';
import { OfferScreen } from './OfferScreen.tsx';

const App = () => <LanguageProvider value={useApp((state) => state.settings.language)}><OfferScreen /><Toasts /></LanguageProvider>;
/** The example order, answered, and the screen of its offer once the boxes are counted. */
const open = async () => {
  await findBoxes();
  render(<App />);
  await vi.waitFor(() => expect(copyLink().disabled).toBe(false));
  return userEvent.setup();
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const copyLink = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Copy the link|Copied)$/ });
const field = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name);
const row = (box: string) => screen.getByRole('switch', { name: `Offer the ${box}` }).closest('tr') as HTMLElement;
const panel = (title: string) => screen.getByRole('heading', { level: 2, name: title }).closest('section') as HTMLElement;
const preview = () => panel('What your client sees').textContent;

beforeEach(() => {
  localStorage.setItem('killian_preferred_unit', 'cm');
  restart();
  restartOffers();
});

describe('nothing leaves that is not right', () => {
  test.each([
    ['no box', async (user: ReturnType<typeof userEvent.setup>) => {
      for (const on of screen.getAllByRole('switch', { checked: true })) await user.click(on);
    }, 'Turn on at least one box to send the offer.'],
    ['a price that cannot be read', async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(field(/^Price per box, 60×40×40/), 'x');
    }, 'One price cannot be read. Correct it, or empty it for a price on request.'],
    ['a wrong address', async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(field('Answers go to'), 'sales at example');
    }, 'The address for the answers does not look right.'],
    ['a day already past', async (user: ReturnType<typeof userEvent.setup>) => {
      await user.clear(field('Valid until'));
      await user.type(field('Valid until'), '2020-01-01');
    }, 'This offer is already over: choose a later day.'],
  ])('%s: sending is off, and the reason is written', async (_, spoil, why) => {
    const user = await open();
    await spoil(user);
    expect(within(panel('Send it')).getByText(why)).toBeTruthy();
    for (const way of [copyLink(), button('Copy the table'), button('Download'), button('See the table')]) expect(way.disabled).toBe(true);
    expect(screen.getByText('See the page').getAttribute('href')).toBeNull();
  });
});

describe('sending', () => {
  test('the link is copied, and the offer is kept', async () => {
    const user = await open();
    await user.click(copyLink());
    expect(await navigator.clipboard.readText()).toMatch(/\/shared#o1/);
    expect(await screen.findByText('Link copied. The offer is kept in My offers.')).toBeTruthy();
    expect(offerStore.get().offers).toHaveLength(1);
    // Another price is another offer: nothing has left yet.
    await user.type(field(/^Price per box, 60×40×40/), '5');
    expect(screen.queryByText(/Link copied/)).toBeNull();
  });
  test('a browser that refuses to save: the link leaves, and the page says that nothing is kept', async () => {
    const user = await open();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Refused.'); });
    await user.click(copyLink());
    expect(await screen.findByText(/^Link copied\. It could not be kept in My offers: this browser refuses to save\./)).toBeTruthy();
    expect(screen.getByText(/Your boxes and offers will be lost when you close the page/)).toBeTruthy();
  });
});

describe('prices', () => {
  test('in another money than My boxes, each figure says what it is there', async () => {
    const user = await open();
    expect(row('60×40×40, C-6440').textContent).not.toMatch(/usually/);
    await user.selectOptions(field('Prices in'), 'EUR');
    expect(row('60×40×40, C-6440').textContent).toMatch(/usually CHF.3\.90 without VAT/);
    expect(screen.getByText('Prices are now in EUR. The figures did not change: check them.')).toBeTruthy();
    await user.selectOptions(field('Prices in'), 'CHF');
    expect(row('60×40×40, C-6440').textContent).not.toMatch(/usually/);
    await user.selectOptions(field('Tax'), 'included');
    expect(row('60×40×40, C-6440').textContent).toMatch(/usually CHF.3\.90 without VAT/);
    expect(screen.getByText('Prices are now with VAT included. The figures did not change: check them.')).toBeTruthy();
  });
  test('one typed for this client shows the usual one, and the total follows', async () => {
    const user = await open();
    await user.clear(field(/^Price per box, 40×30×30/));
    await user.type(field(/^Price per box, 40×30×30/), '1.50');
    expect(row('40×30×30, C-4330').textContent).toMatch(/3 boxes, 83% full.*usually 1\.60.*CHF.4\.50/);
    await user.clear(field(/^Price per box, 40×30×30/));
    expect(row('40×30×30, C-4330').textContent).toMatch(/usually 1\.60.*On request/);
  });
});

test('the sizes can be given in another unit to this client alone', async () => {
  const user = await open();
  expect(preview()).toContain('60×40×40');
  await user.selectOptions(field('Sizes in'), 'mm');
  expect(preview()).toContain('600×400×400');
  expect(row('60×40×40, C-6440')).toBeTruthy(); // the seller still reads centimetres
});

test('without an answer, the offers already sent are one click away', async () => {
  const user = await open();
  await user.click(copyLink());
  await screen.findByText(/Link copied/);
  localStorage.removeItem('killian_order');
  sessionStorage.clear(); // the next day
  act(restart);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No choice yet');
  expect(screen.getByRole('link', { name: 'My offers (1)' }).getAttribute('href')).toBe('#offers');
});

test('the words follow the language', async () => {
  await open();
  updateSettings({ language: 'fr' });
  expect(await screen.findByText('Votre client choisit sa boîte et répond par mail.')).toBeTruthy();
});
