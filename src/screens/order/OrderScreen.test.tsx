import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { changeForm, offerStore, readyForm, restartOffers } from '../../app/offerState.ts';
import { appStore, findBoxes, setDraft, restart, startOrder, useApp } from '../../app/state.ts';
import { exampleDraft } from '../../domain/order.ts';
import { changeLine } from '../../domain/orderEdit.ts';
import type { DraftLine, Language, LengthUnit } from '../../domain/types.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import { stopSearch } from '../../packing/client.ts';
import { toUnits } from '../../packing/units.ts';
import { Toasts } from '../../ui/Toasts.tsx';
import { OrderScreen } from './OrderScreen.tsx';

const drawnSwatches = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../drawing/Swatch.tsx', () => ({
  Swatch: () => {
    drawnSwatches.count++;
    return null;
  },
}));

const App = () => (
  <LanguageProvider value={useApp((state) => state.settings.language)}>
    <OrderScreen />
    <Toasts />
  </LanguageProvider>
);

interface Start {
  language?: Language;
  unit?: LengthUnit;
  /** An order of the person's own, instead of the example. */
  lines?: Partial<DraftLine>[];
  phone?: boolean;
}

const open = ({ language = 'en', unit = 'cm', lines, phone }: Start = {}) => {
  localStorage.setItem('killian_preferred_unit', unit);
  localStorage.setItem('killian_settings', JSON.stringify({ language }));
  if (lines) localStorage.setItem('killian_order', JSON.stringify({ unit, shipments: '1', lines }));
  window.location.hash = '#order';
  // The only question the screen asks: is there room for the table?
  vi.stubGlobal('matchMedia', () => ({ matches: !phone, addEventListener: () => {}, removeEventListener: () => {} }));
  restart();
  render(<App />);
  return userEvent.setup();
};

afterEach(() => {
  stopSearch();
  cleanup();
  vi.unstubAllGlobals();
});

const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** The three sizes of a product, as the fields say them. */
const sizes = (product: string, [length, width, height] = ['Length', 'Width', 'Height']) =>
  [length, width, height].map((side) => field(`${side}, ${product}`).value);
const productNames = () => screen.getAllByRole<HTMLTextAreaElement>('textbox', { name: /^(Name of product|Nom du produit) \d+$/ }).map(({ value }) => value);
/** The button of a message, such as "Undo". The last one: those of the tests before may still be there. */
const undo = (message: string, word = 'Undo') => within(screen.getAllByText(message).at(-1)?.parentElement as HTMLElement).getByRole('button', { name: word });

describe('typing an order and looking for the box', () => {
  test('in English: the title follows, and Enter leads to the answer', async () => {
    const user = open();
    expect(screen.getByRole('heading', { level: 1, name: '17 items' })).toBeDefined();
    expect(screen.getByText('4 products, 90 litres in all.')).toBeDefined();
    expect(screen.getByRole('img', { name: '17 items to pack: 4 × Valve body, 6 × Filter cartridge, 3 × Hose kit, 4 × Seal kit' })).toBeDefined();

    await user.click(button('Clear this example'));
    expect(screen.getByRole('heading', { level: 1, name: 'New order' })).toBeDefined();
    await user.keyboard('Valve body');
    for (const [name, text] of [['Length', '30'], ['Width', '20'], ['Height', '20'], ['Items', '4']]) await user.type(field(`${name}, Valve body`), text);
    expect(screen.getByRole('heading', { level: 1, name: '4 items' })).toBeDefined();
    expect(screen.getByText('1 product, 48 litres in all.')).toBeDefined();

    await user.keyboard('{Enter}');
    await waitFor(() => expect(window.location.hash).toBe('#box'));
    expect(appStore.get().search?.order.products).toEqual([
      { name: 'Valve body', length: toUnits(30, 'cm'), width: toUnits(20, 'cm'), height: toUnits(20, 'cm'), quantity: 4, upright: false },
    ]);
  });

  test('in French: a comma is a decimal sign', async () => {
    const user = open({ language: 'fr' });
    expect(screen.getByText('4\u00a0produits, 90\u00a0litres en tout.', { normalizer: (text) => text })).toBeDefined();
    await user.click(button('Effacer l’exemple'));
    await user.keyboard('Joint');
    for (const [name, text] of [['Longueur', '12,5'], ['Largeur', '10'], ['Hauteur', '10'], ['Quantité', '2']]) await user.type(field(`${name}, Joint`), text);
    expect(field('Longueur, Joint').value).toBe('12,5');
    expect(screen.getByText('1\u00a0produit, 2,5\u00a0litres en tout.', { normalizer: (text) => text })).toBeDefined();
    await user.click(button('Trouver ma boîte'));
    await waitFor(() => expect(window.location.hash).toBe('#box'));
    expect(appStore.get().search?.order.products[0].length).toBe(toUnits(12.5, 'cm'));
  });

  test('Enter also works from a name, and never breaks its line', async () => {
    const user = open();
    await user.type(field('Name of product 1'), ' DN 25{Enter}');
    expect(field('Name of product 1').value).toBe('Valve body DN 25');
    await waitFor(() => expect(window.location.hash).toBe('#box'));
  });
});

describe('something is missing', () => {
  test('it is said in words, next to the product, and the focus goes there', async () => {
    const user = open();
    await user.clear(field('Height, Hose kit'));
    await user.clear(field('Items, Seal kit'));
    await user.click(button('Find my box'));
    expect(screen.getByText('Hose kit: the height is missing.')).toBeDefined();
    expect(screen.getByText('Seal kit: the number of items is missing.')).toBeDefined();
    const height = field('Height, Hose kit');
    expect(document.activeElement).toBe(height);
    expect(document.getElementById(height.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Hose kit: the height is missing.');
    expect(window.location.hash).toBe('#order');

    await user.keyboard('10');
    expect(screen.queryByText(/^Hose kit:/)).toBeNull();
    expect(screen.getByText(/^Seal kit:/)).toBeDefined();
  });

  test('in French too', async () => {
    const user = open({ language: 'fr' });
    await user.clear(field('Longueur, Cartouche'));
    await user.clear(field('Hauteur, Cartouche'));
    await user.click(button('Trouver ma boîte'));
    expect(screen.getByText('Cartouche : il manque la longueur et la hauteur.')).toBeDefined();
    expect(document.activeElement).toBe(field('Longueur, Cartouche'));
  });

  test('what cannot be read is shown as typed', async () => {
    const user = open();
    await user.clear(field('Width, Valve body'));
    await user.type(field('Width, Valve body'), 'abc');
    await user.clear(field('Items, Valve body'));
    await user.type(field('Items, Valve body'), '1.5');
    await user.click(button('Find my box'));
    expect(screen.getByText('Valve body: “abc” cannot be the width, type a number such as 1200 or 12.5. “1.5” cannot be the number of items, type a whole number up to a million.')).toBeDefined();
  });

  test('an empty order says so, and a product added later is not judged before the next search', async () => {
    const user = open();
    await user.click(button('Clear this example'));
    await user.click(button('Find my box'));
    expect(screen.getByRole('alert').textContent).toMatch(/^Nothing to pack yet/);
    expect(document.activeElement).toBe(field('Length, Product 1'));
    await user.keyboard('30');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/missing/)).toBeNull();
  });

  test('the number of shipments', async () => {
    const user = open();
    await user.clear(field('Number of shipments'));
    await user.type(field('Number of shipments'), 'two');
    await user.click(button('Find my box'));
    expect(screen.getByText('“two” cannot be the number of shipments, type a whole number up to a million.')).toBeDefined();
    expect(document.activeElement).toBe(field('Number of shipments'));
  });
});

describe('pasting three sizes at once', () => {
  test('fills the three fields, wherever it is pasted', async () => {
    const user = open();
    await user.click(field('Width, Seal kit'));
    await user.paste('30 x 20 x 10');
    expect(sizes('Seal kit')).toEqual(['30', '20', '10']);
    await user.click(field('Length, Hose kit'));
    await user.paste('300×200,5×100 mm');
    expect(sizes('Hose kit')).toEqual(['300 mm', '200,5 mm', '100 mm']);
  });
  test('a single size is pasted as usual', async () => {
    const user = open();
    await user.clear(field('Width, Seal kit'));
    await user.click(field('Width, Seal kit'));
    await user.paste('12.5');
    expect(sizes('Seal kit')).toEqual(['15', '12.5', '10']);
  });
});

describe('products come and go', () => {
  test('a new product gets the focus on its name', async () => {
    const user = open();
    await user.click(button('Add a product'));
    expect(document.activeElement).toBe(field('Name of product 5'));
    expect(screen.getByRole('heading', { level: 1, name: '17 items' })).toBeDefined();
  });

  test('a product removed can be taken back, at its place', async () => {
    const user = open();
    await user.click(button('Remove Filter cartridge'));
    expect(productNames()).toEqual(['Valve body', 'Hose kit', 'Seal kit']);
    expect(screen.getByRole('heading', { level: 1, name: '11 items' })).toBeDefined();
    await user.click(undo('Removed: Filter cartridge'));
    expect(productNames()).toEqual(['Valve body', 'Filter cartridge', 'Hose kit', 'Seal kit']);
    expect(sizes('Filter cartridge')).toEqual(['20', '20', '10']);
    expect(screen.queryByText('Removed: Filter cartridge')).toBeNull();
  });

  test('in French, a name is never given an article nor a gender', async () => {
    const user = open({ language: 'fr' });
    await user.click(button('Retirer Cartouche'));
    await user.click(undo('Produit retiré : Cartouche', 'Annuler'));
    expect(productNames()).toEqual(['Corps de vanne', 'Cartouche', 'Kit de flexibles', 'Kit de joints']);
  });

  test('clearing the example, then a real order: both can be undone', async () => {
    const user = open();
    await user.click(button('Clear this example'));
    expect(productNames()).toEqual(['']);
    expect(document.activeElement).toBe(field('Name of product 1'));
    await user.click(undo('Example cleared.'));
    expect(productNames()).toEqual(['Valve body', 'Filter cartridge', 'Hose kit', 'Seal kit']);

    await user.type(field('Name of product 1'), ' 2');
    expect(screen.queryByRole('button', { name: 'Clear this example' })).toBeNull();
    await user.click(button('New order'));
    expect(productNames()).toEqual(['']);
    await user.click(undo('New order started.'));
    expect(productNames()[0]).toBe('Valve body 2');
  });

  test('an empty order offers the example', async () => {
    const user = open();
    await user.click(button('Clear this example'));
    await user.click(button('Show an example'));
    expect(productNames()).toEqual(['Valve body', 'Filter cartridge', 'Hose kit', 'Seal kit']);
    expect(button('Clear this example')).toBeDefined();
  });

  test('a hundred products at most: what a link can carry', async () => {
    const { draft } = appStore.get();
    setDraft({ ...draft, lines: Array.from({ length: 100 }, (_, i) => ({ ...draft.lines[0], id: `line-${i}`, name: `P${i + 1}` })) });
    const user = open();
    await user.click(button('Add a product'));
    expect(appStore.get().draft.lines).toHaveLength(100);
    expect(screen.getByText('An order holds 100 products at most. Start another one for the rest.')).toBeDefined();
  });

  test('a product can be kept upright', async () => {
    const user = open();
    await user.click(button('Keep upright, Hose kit'));
    expect(button('Keep upright, Hose kit').getAttribute('aria-pressed')).toBe('true');
    expect(appStore.get().draft.lines.map(({ upright }) => upright)).toEqual([false, false, true, false]);
  });
});

describe('changing the unit', () => {
  const lines = [{ id: 'a', name: 'Tube', length: '15', width: '10', height: '2,5', quantity: '4' }];

  test('converts the sizes, says so, and can keep the numbers as typed', async () => {
    const user = open({ lines });
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'inches');
    expect(sizes('Tube')).toEqual(['5.906', '3.937', '0.984']);
    expect(screen.getByText('Sizes converted to inches.')).toBeDefined();
    expect(screen.getByText('1 product, 1.5 litres in all.')).toBeDefined();

    await user.click(button('Keep the numbers as typed'));
    expect(sizes('Tube')).toEqual(['15', '10', '2,5']);
    expect(screen.queryByText('Sizes converted to inches.')).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Sizes in').value).toBe('in');
    expect(screen.getByText('1 product, 25 litres in all.')).toBeDefined();
  });

  test('in French, through millimetres: what was typed is what comes back', async () => {
    const user = open({ lines, language: 'fr' });
    await user.selectOptions(screen.getByLabelText('Tailles en'), 'mm');
    await user.selectOptions(screen.getByLabelText('Tailles en'), 'pouces');
    expect(sizes('Tube', ['Longueur', 'Largeur', 'Hauteur'])).toEqual(['5,906', '3,937', '0,984']);
    await user.click(button('Garder les nombres saisis'));
    expect(sizes('Tube', ['Longueur', 'Largeur', 'Hauteur'])).toEqual(['15', '10', '2,5']);
  });

  test('the gap typed a moment ago is one of the numbers to keep', async () => {
    const user = open({ lines, unit: 'in' });
    await user.clear(field('Gap to leave at the walls, in inches'));
    await user.type(field('Gap to leave at the walls, in inches'), '0.5');
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'cm');
    expect(field('Gap to leave at the walls, in cm').value).toBe('1.27');
    await user.click(button('Keep the numbers as typed'));
    expect(field('Gap to leave at the walls, in cm').value).toBe('0.5');
    expect(appStore.get().settings.margin).toBe(toUnits(0.5, 'cm'));
  });

  test('a gap set another day is a length like the others: it stays what it is', async () => {
    localStorage.setItem('killian_margin_inches', String(1 / 2.54));
    const user = open({ lines });
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'mm');
    await user.click(button('Keep the numbers as typed'));
    expect(field('Gap to leave at the walls, in mm').value).toBe('10');
  });

  test('back to the first unit, nothing is left to say', async () => {
    const user = open({ lines });
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'inches');
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'cm');
    expect(sizes('Tube')).toEqual(['15', '10', '2,5']);
    expect(screen.queryByText(/converted/)).toBeNull();
  });
});

describe('the gap at the walls', () => {
  test('is saved as typed, and follows the unit', async () => {
    const user = open();
    const gap = field('Gap to leave at the walls, in cm');
    await user.clear(gap);
    await user.type(gap, '0,3');
    expect(gap.value).toBe('0,3');
    expect(appStore.get().settings.margin).toBe(toUnits(0.3, 'cm'));
    await user.selectOptions(screen.getByLabelText('Sizes in'), 'mm');
    expect(gap.value).toBe('3');
  });

  test('when it cannot be read, says so and keeps the last good value', async () => {
    const user = open();
    const gap = field('Gap to leave at the walls, in cm');
    await user.clear(gap);
    await user.type(gap, '0.5');
    await user.type(gap, 'x');
    expect(screen.getByRole('alert').textContent).toBe('“0.5x” cannot be the gap. 0.5 cm is still used.');
    expect(appStore.get().settings.margin).toBe(toUnits(0.5, 'cm'));
  });
});

test('several shipments: the products are the content of one', async () => {
  const user = open();
  await user.clear(field('Number of shipments'));
  await user.type(field('Number of shipments'), '3');
  expect(screen.getByText('The products above are for one shipment. 3 shipments make 51 items in all.')).toBeDefined();
  expect(screen.getByRole('heading', { level: 1, name: '17 items' })).toBeDefined();
});

describe('while searching', () => {
  test('says what it does, and can be stopped', async () => {
    vi.stubGlobal('Worker', class {
      postMessage() {}
      terminate() {}
    });
    const user = open();
    await user.click(button('Find my box'));
    expect(button('Looking at your 5 boxes…')).toBeDefined();
    await user.click(button('Stop'));
    await waitFor(() => expect(button('Find my box')).toBeDefined());
    expect(document.activeElement).toBe(button('Find my box'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(window.location.hash).toBe('#order');
  });

  test('something missing, seen from another screen: it is said on arrival, with the focus on it', async () => {
    const seen = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
    open({ lines: [{ name: 'Tube', length: '1', width: '1', height: '1', quantity: '1' }, { name: 'Vis', length: '1', width: '1', quantity: '4' }], phone: true });
    cleanup();
    await findBoxes(); // the button "Find my box again", on another screen
    render(<App />);
    expect(screen.getByText('Vis: the height is missing.')).toBeDefined();
    expect(document.activeElement).toBe(field('Height, Vis'));
    // On a phone the words would be under the bar: they are brought into sight, not only the field.
    expect(seen.mock.contexts.at(-1)).toBe(screen.getByText('Vis: the height is missing.'));

    // Put right, it is forgotten: the next time one arrives, the focus does not go there.
    act(() => setDraft(changeLine(appStore.get().draft, appStore.get().draft.lines[1].id, { height: '2' })));
    cleanup();
    render(<App />);
    expect(productNames()).toEqual(['Tube']);
    expect(document.activeElement).not.toBe(field('Height, Tube'));
  });

  test('when the calculation breaks, says so', async () => {
    vi.stubGlobal('Worker', class {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: ((event: { message: string }) => void) | null = null;
      postMessage() {
        queueMicrotask(() => {
          this.onmessage?.({ data: 'ready' });
          this.onerror?.({ message: 'out of memory' });
        });
      }
      terminate() {}
    });
    const user = open();
    await user.click(button('Find my box'));
    expect((await screen.findByRole('alert')).textContent).toBe('The calculation stopped before the end. Try again, or with fewer products.');
    expect(button('Find my box')).toBeDefined();
    expect(window.location.hash).toBe('#order');
  });

  test('someone who has gone to another screen is not brought back', async () => {
    const user = open();
    await user.click(field('Items, Seal kit'));
    window.location.hash = '#boxes';
    await user.keyboard('{Enter}');
    await waitFor(() => expect(appStore.get().search).not.toBeNull());
    await act(async () => {});
    expect(window.location.hash).toBe('#boxes');
  });
});

describe('an order emptied product by product', () => {
  const removeAll = async (user: ReturnType<typeof userEvent.setup>) => {
    for (const name of ['Lamp', 'Vase']) await user.click(button(`Remove ${name}`));
  };
  const lines = [{ name: 'Lamp', length: '15', width: '15', height: '40', quantity: '3' }, { name: 'Vase', length: '20', width: '20', height: '30', quantity: '4' }];

  test('is a new order, as the screen says: nothing of the last client goes to the next', async () => {
    const user = open({ lines });
    restartOffers();
    await act(() => findBoxes());
    readyForm();
    changeForm({ client: 'Anna', currency: 'EUR' });
    const { orderId } = appStore.get();
    await removeAll(user);
    expect(screen.getByRole('heading', { level: 1, name: 'New order' })).toBeDefined();
    expect(appStore.get().orderId).not.toBe(orderId);

    await user.click(undo('New order started.'));
    expect(productNames()).toEqual(['Vase']);
    readyForm();
    expect(offerStore.get()).toMatchObject({ orderId, form: { client: 'Anna', currency: 'EUR' } });
  });

  test('emptied by hand, it is still the order of that client: the button to start another one stays', async () => {
    const user = open({ lines: [lines[0]] });
    restartOffers();
    await act(() => findBoxes());
    readyForm();
    act(() => changeForm({ client: 'Anna' }));
    for (const name of ['Length', 'Width', 'Height', 'Items']) await user.clear(field(`${name}, Lamp`));
    await user.clear(field('Name of product 1'));
    expect(screen.getByRole('heading', { level: 1, name: '0 items' })).toBeDefined();
    await user.click(button('New order'));
    expect(screen.getByRole('heading', { level: 1, name: 'New order' })).toBeDefined();
    expect(button('Show an example')).toBeDefined();
    await user.click(undo('New order started.'));
    readyForm();
    expect(offerStore.get().form?.client).toBe('Anna');
  });

  test('a line left empty does not start another order when it is removed', async () => {
    const user = open({ lines });
    const { orderId } = appStore.get();
    await user.click(button('Add a product'));
    await user.click(button('Remove Product 3'));
    await user.click(button('Remove Lamp'));
    expect(appStore.get().orderId).toBe(orderId);
    expect(productNames()).toEqual(['Vase']);
  });
});

test('back from an old offer to the order that was typed: it is said, and what was changed in the old offer can come back', async () => {
  const user = open({ lines: [{ name: 'Lamp', length: '15', width: '15', height: '40', quantity: '3' }] });
  act(() => {
    restartOffers();
    const { draft, orderId } = appStore.get();
    startOrder({ ...draft, lines: [{ ...draft.lines[0], id: 'old', name: 'Tube' }] });
    offerStore.set({ aside: { orderId: appStore.get().orderId, place: { draft, orderId, lookedAt: null, form: null } } });
  });
  expect(productNames()).toEqual(['Tube']);
  await user.click(button('Go back to it'));
  expect(productNames()).toEqual(['Lamp']);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Lamp');
  expect(screen.queryByRole('button', { name: 'Go back to it' })).toBeNull();
  await user.click(undo('The order from before is back.'));
  expect(productNames()).toEqual(['Tube']);
  expect(button('Go back to it')).toBeDefined();

  // Pressed late, that undo does not erase what was typed since.
  await user.click(button('Go back to it'));
  await user.type(field('Name of product 1'), ' shade');
  await user.click(undo('The order from before is back.'));
  expect(productNames()).toEqual(['Tube']);
  await user.click(undo('The order from before is back.'));
  expect(productNames()).toEqual(['Lamp shade']);
});

describe('on a phone', () => {
  test('one product is open at a time', async () => {
    const user = open({ phone: true });
    expect(productNames()).toEqual(['Valve body']);
    await user.click(button('Edit Hose kit 40 × 10 × 10 cm Items 3'));
    expect(productNames()).toEqual(['Hose kit']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Hose kit');
    expect(button('Edit Valve body 30 × 20 × 20 cm Items 4')).toBeDefined();
  });

  test('a problem in a closed product opens it', async () => {
    const user = open({ phone: true, language: 'fr', lines: [{ name: 'Tube', length: '1', width: '1', height: '1', quantity: '1' }, { name: 'Vis', length: '1' }] });
    await user.click(button('Trouver ma boîte'));
    expect(document.activeElement).toBe(field('Largeur, Vis'));
    expect(screen.getByText('Vis : il manque la largeur, la hauteur et la quantité.')).toBeDefined();
  });

  test('nothing filled in: the first product opens again', async () => {
    const user = open({ phone: true, lines: [{ name: '' }, { name: '' }] });
    await user.click(screen.getAllByRole('button', { name: /^Edit Product 1 No size yet/ })[0]);
    await user.click(button('Find my box'));
    expect(document.activeElement).toBe(field('Length, Product 1'));
    expect(document.activeElement?.id).toContain(appStore.get().draft.lines[0].id);
  });

  test('adding and removing products', async () => {
    const user = open({ phone: true });
    await user.click(button('Add a product'));
    expect(document.activeElement).toBe(field('Name of product 5'));
    await user.click(button('Remove Product 5'));
    expect(productNames()).toEqual(['Seal kit']);
  });
});

test('with 100 products, a letter typed in one does not draw the others again', async () => {
  const user = open({ lines: Array.from({ length: 100 }, (_, i) => ({ ...exampleDraft('cm').lines[i % 4], id: `line-${i}` })) });
  const name = field('Name of product 50');
  await user.click(name);
  drawnSwatches.count = 0;
  await user.keyboard('X');
  expect(name.value).toBe('Filter cartridgeX');
  expect(drawnSwatches.count).toBeLessThanOrEqual(2);
});
