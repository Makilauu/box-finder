import { describe, expect, test } from 'vitest';
import { planBox, toUnits } from '../packing/index.ts';
import type { LengthUnit } from '../packing/units.ts';
import { exampleBoxes, sizeOf } from './boxes.ts';
import {
  checkDraft, convertDraft, draftOf, emptyDraft, emptyLine, exampleDraft, loadDraft, orderLines, positionsOf, readyProducts, saveDraft, totalsOf,
  translateExample,
} from './order.ts';
import { changeLine } from './orderEdit.ts';
import type { DraftLine, OrderDraft } from './types.ts';

const cm = (value: number) => toUnits(value, 'cm');

const product = (name: string, length: string, width: string, height: string, quantity = '1'): DraftLine =>
  ({ ...emptyLine(), name, length, width, height, quantity });
const orderOf = (unit: LengthUnit, ...lines: DraftLine[]): OrderDraft => ({ unit, shipments: '1', lines });

/** What the fields of a line say. */
const sizes = ({ lines }: OrderDraft, line = 0) => [lines[line].length, lines[line].width, lines[line].height];
/** The same order after changing the unit several times in a row. */
const through = (draft: OrderDraft, ...units: LengthUnit[]) => units.reduce((current, unit) => convertDraft(current, unit, 'en'), draft);
const names = ({ lines }: OrderDraft) => lines.map((line) => line.name);

describe('checking an order', () => {
  test('what is typed becomes exact sizes and whole numbers', () => {
    const { order } = checkDraft({ ...orderOf('cm', product(' Hose kit ', '40', '12,5', '100 mm', '1 200')), shipments: '3' });
    expect(order).toEqual({
      shipments: 3,
      products: [{ name: 'Hose kit', length: cm(40), width: cm(12.5), height: cm(10), quantity: 1200, upright: false }],
    });
  });

  test('everything that is missing or unreadable is listed, from top to bottom', () => {
    const draft = { ...orderOf('cm', product('A', '30', '', 'abc', '0'), product('B', '1', '1', '1')), shipments: '1.5' };
    const id = draft.lines[0].id;
    expect(checkDraft(draft)).toEqual({
      order: null,
      problems: [
        { line: id, field: 'width' }, { line: id, field: 'height' }, { line: id, field: 'quantity' },
        { line: null, field: 'shipments' },
      ],
    });
  });

  test('blank lines do not count, and no number of shipments means one', () => {
    const { order } = checkDraft({ ...orderOf('cm', emptyLine(), product('A', '1', '1', '1'), emptyLine()), shipments: ' ' });
    expect(order?.products.map((p) => p.name)).toEqual(['A']);
    expect(order?.shipments).toBe(1);
  });

  test('an empty order says so', () => {
    expect(checkDraft(emptyDraft('cm')).problems).toEqual([{ line: null, field: 'lines' }]);
  });

  test('a product kept upright only stands on its base', () => {
    const line = { ...product('Bottle', '8', '8', '30'), upright: true };
    const [upright, free] = orderLines({ products: checkDraft(orderOf('cm', line, { ...line, upright: false })).order?.products ?? [] });
    expect(upright.vertical).toEqual(['height']);
    expect(free.vertical).toHaveLength(3);
  });
});

describe('the example of the first visit', () => {
  test.each(['cm', 'mm', 'in'] as const)('fills one box to 94%% when the app counts in %s', (unit) => {
    const { order } = checkDraft(exampleDraft(unit));
    const box = exampleBoxes(unit).find(({ name }) => name === 'C-6440');
    if (!order || !box) throw new Error('No example.');
    const plan = planBox(orderLines(order), sizeOf(box), 0);
    expect(plan?.boxes).toBe(1);
    expect(plan?.fill).toBeCloseTo(0.9375, 3);
  });

  test('speaks the language of the app, as long as it is untouched', () => {
    const example = exampleDraft('cm');
    const french = translateExample(example, 'fr');
    expect(names(french)).toEqual(['Corps de vanne', 'Cartouche', 'Kit de flexibles', 'Kit de joints']);
    expect(translateExample(french, 'en')).toEqual(example);
    const { isExample: _, ...own } = example;
    expect(translateExample(own, 'fr')).toBe(own);
  });

  test('has round sizes in inches too', () => {
    expect(sizes(exampleDraft('in'))).toEqual(['12', '8', '8']);
    expect(sizes(exampleDraft('in'), 3)).toEqual(['6', '4', '4']);
  });
});

describe('totals, for the title', () => {
  test('17 items of 4 products, 90 litres', () => {
    expect(totalsOf(readyProducts(exampleDraft('cm')))).toEqual({ products: 4, items: 17, litres: 90 });
  });

  test('one shipment, and only the lines that are complete', () => {
    const draft = orderOf('cm', product('A', '10', '10', '10', '4'), product('No height yet', '10', '10', '', '50'), emptyLine());
    expect(totalsOf(readyProducts({ ...draft, shipments: '12' }))).toEqual({ products: 1, items: 4, litres: 4 });
    expect(totalsOf(readyProducts(emptyDraft('cm')))).toEqual({ products: 0, items: 0, litres: 0 });
  });

  test('a product keeps its place, so its pattern, while the one above is being typed', () => {
    const draft = orderOf('cm', product('A', '10', '', '10'), emptyLine(), product('B', '10', '10', '10'), emptyLine());
    expect(positionsOf(draft.lines)).toEqual([0, 1, 1, 2]);
    expect(readyProducts(draft).map(({ name, position }) => [name, position])).toEqual([['B', 1]]);
  });
});

describe('changing the unit', () => {
  test('converts the sizes and nothing else', () => {
    const draft = orderOf('cm', { ...product('Tube', '30', '2,5', '10', '4'), upright: true });
    const converted = through(draft, 'mm');
    expect(sizes(converted)).toEqual(['300', '25', '100']);
    expect(converted.lines[0]).toMatchObject({ name: 'Tube', quantity: '4', upright: true });
  });

  test.each<[string, LengthUnit, LengthUnit[]]>([
    ['15', 'cm', ['mm', 'in', 'cm']],
    ['15', 'cm', ['in', 'cm']],
    ['15', 'cm', ['in', 'mm', 'in', 'mm', 'cm']],
    ['12,345', 'cm', ['mm', 'in', 'cm']],
    ['300 mm', 'cm', ['in', 'mm', 'cm']],
    ['3 15/16', 'in', ['cm', 'mm', 'in']],
    ['0.0625', 'in', ['mm', 'cm', 'in']],
  ])('"%s" in %s comes back exactly after %j', (text, unit, units) => {
    expect(sizes(through(orderOf(unit, product('A', text, '1', '1')), ...units))[0]).toBe(text);
  });

  test('the comma stays a comma in French', () => {
    expect(sizes(convertDraft(orderOf('cm', product('A', '15', '1', '1')), 'in', 'fr'))[0]).toBe('5,906');
  });

  test('what is not a clear size stays as typed', () => {
    expect(sizes(through(orderOf('cm', product('A', 'about 30', '', '10')), 'mm'))).toEqual(['about 30', '', '100']);
  });

  test('a size edited since then is converted from its new value', () => {
    const inInches = through(orderOf('cm', product('A', '15', '20', '1')), 'in');
    const edited = changeLine(inInches, inInches.lines[0].id, { length: '6' });
    expect(sizes(through(edited, 'cm')).slice(0, 2)).toEqual(['15.24', '20']);
  });

  test('never changes the answer: four 15 cm pieces still fill a 60 cm box', () => {
    const draft = orderOf('cm', product('A', '15', '40', '40', '4'));
    const box = { length: cm(60), width: cm(40), height: cm(40) };
    for (const units of [['in'], ['mm', 'in']] as LengthUnit[][]) {
      const { order } = checkDraft(through(draft, ...units));
      expect(order).toEqual(checkDraft(draft).order);
      expect(planBox(orderLines(order ?? { products: [] }), box, 0)?.boxes).toBe(1);
    }
  });

  test('is remembered after a reload', () => {
    saveDraft(through(orderOf('cm', product('A', '15', '12,345', '1')), 'mm', 'in'));
    const again = loadDraft('in');
    expect(sizes(again).slice(0, 2)).toEqual(['5.906', '4.86']);
    expect(sizes(through(again, 'cm')).slice(0, 2)).toEqual(['15', '12,345']);
  });
});

test('an order that was sent comes back to the last unit, whatever the unit it was typed in', () => {
  const typed = [[7.0625, 5, 0.125], [12.7, 3.175, 1200], [30, 12.5, 0.1]] as const;
  for (const unit of ['in', 'mm', 'cm'] as const) {
    const products = typed.map(([length, width, height]) =>
      ({ name: 'A', length: toUnits(length, unit), width: toUnits(width, unit), height: toUnits(height, unit), quantity: 3, upright: true }));
    const sent = { products, shipments: 4 };
    const draft = draftOf(sent, unit, 5);
    expect(checkDraft(draft).order).toEqual(sent);
    for (const other of ['in', 'mm', 'cm'] as const) expect(checkDraft(convertDraft(draft, other, 'fr')).order).toEqual(sent);
  }
});

describe('saving the order', () => {
  test('nothing typed is lost, even with 100 products', () => {
    const lines = Array.from({ length: 100 }, (_, i) => product(`Part ${i}`, '12,5', 'abc', ''));
    const draft = { ...orderOf('mm', ...lines), shipments: '7' };
    expect(saveDraft(draft)).toBe(true);
    expect(loadDraft('cm')).toEqual(draft);
  });

  test('each tab keeps its own order, a new tab starts from the last one', () => {
    saveDraft(orderOf('cm', product('This tab', '1', '1', '1')));
    localStorage.setItem('killian_order', JSON.stringify(orderOf('cm', product('Other tab', '2', '2', '2'))));
    expect(names(loadDraft('cm'))).toEqual(['This tab']);
    sessionStorage.clear();
    expect(names(loadDraft('cm'))).toEqual(['Other tab']);
  });

  test.each(['{', 'null', '[]', '{"unit":"cm","lines":[]}', '{"unit":"ft","lines":[{}]}'])('%s in the storage is not an order: the example', (text) => {
    localStorage.setItem('killian_order', text);
    expect(loadDraft('cm').isExample).toBe(true);
  });

  test('strange lines are repaired, not trusted', () => {
    localStorage.setItem('killian_order', JSON.stringify({ unit: 'cm', lines: [null, 3, { name: 5, length: 30, typed: { length: { text: 1 }, width: 'x' } }] }));
    const { lines } = loadDraft('cm');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ name: '5', length: '30', width: '', quantity: '', upright: false });
    expect(checkDraft(changeLine({ unit: 'cm', shipments: '1', lines }, lines[0].id, { width: '1', height: '1', quantity: '1' })).order?.products[0].length).toBe(cm(30));
  });
});
