import { describe, expect, test, vi } from 'vitest';
import type { Order, OrderProduct } from '../domain/types.ts';
import type { Contents } from '../drawing/groupDrawing.ts';
import type { Offer, OfferChoice } from '../links/offerLink.ts';
import { toUnits } from '../packing/units.ts';
import { describePdf, makePdf } from './pdf.ts';

/** The library itself is not at stake here. */
vi.mock('pdfmake/build/pdfmake.min', () => ({
  default: { addVirtualFileSystem: () => {}, addFonts: () => {}, createPdf: () => ({ getBlob: () => Promise.resolve(new Blob(['a page'])) }) },
}));

const cm = (value: number) => toUnits(value, 'cm');
const size = (length: number, width: number, height: number) => ({ length: cm(length), width: cm(width), height: cm(height) });
const product = (name: string): OrderProduct => ({ ...size(30, 20, 20), name, quantity: 4, upright: false });
const choice = (boxes: number, price: number | null): OfferChoice => ({ ...size(60, 40, 40), name: 'C-6440', boxes, fill: 0.75, price });
const order = (shipments = 1, products = [product('Valve body')]): Order => ({ shipments, products });
const offer: Offer = {
  reference: '261226-1', date: '2026-12-26', validUntil: '2027-01-26', language: 'en', unit: 'cm', company: 'Example Boxes', email: 'sales@example.com',
  client: 'Zoé & Co', note: 'Delivery on Monday', currency: 'CHF', vat: 'excluded', margin: 0, order: order(), choices: [choice(3, 1.6), choice(1, 3.9)],
};
const drawn: Contents = [{ repeat: 1, items: [{ product: 0, x: 0, y: 0, z: 0, ...size(30, 20, 20) }] }];

interface Part { text?: unknown; svg?: string; stack?: unknown[]; columns?: unknown[]; fontSize?: number; noWrap?: boolean; wordBreak?: string }

/** The piece of the page that holds exactly this text, with its style. */
const pieceWith = (part: unknown, wanted: string): Part | undefined => {
  if (Array.isArray(part)) return part.map((one) => pieceWith(one, wanted)).find(Boolean);
  if (typeof part !== 'object' || part === null) return undefined;
  const { text, stack, columns } = part as Part;
  return text === wanted ? part as Part : pieceWith([text, stack, columns].filter(Array.isArray), wanted);
};

/** The texts of the page, one for each paragraph, as someone reads them. */
const paragraphs = (part: unknown): string[] => {
  if (typeof part === 'string') return [part];
  if (Array.isArray(part)) return part.flatMap(paragraphs);
  const { text, stack = [], columns = [] } = part as Part;
  return [...(text === undefined ? [] : [paragraphs(text).join('')]), ...paragraphs([...stack, ...columns])];
};
const read = (changes: Partial<Offer> = {}, contents: Contents = drawn) => {
  const changed = { ...offer, ...changes };
  return paragraphs(describePdf(changed, changed.choices.map(() => contents), 'https://boxfinder.borowiec.ch/shared#o1x').content);
};

describe('what the PDF says', () => {
  test('who it comes from, who it is for, and what everything costs before the price of one box', () => {
    const page = read();
    expect(page).toEqual(expect.arrayContaining(['Example Boxes', 'Offer 261226-1 for Zoé & Co\n26\u00a0December 2026, valid until 26\u00a0January 2027', 'Delivery on Monday']));
    const first = page.indexOf('3 boxes, 75% full');
    expect(page.slice(first, first + 4)).toEqual(['3 boxes, 75% full', 'CHF\u00a04.80', 'for 3 boxes', 'CHF\u00a01.60 per box']);
  });

  test('several shipments: the boxes and the price of all of them, and what the drawing shows', () => {
    const page = read({ order: order(100) });
    expect(page).toEqual(expect.arrayContaining(['300 boxes, 75% full', 'CHF\u00a0480.00', 'for 300 boxes', 'This content, sent 100 times.', 'For one shipment.']));
    expect(read()).not.toContain('For one shipment.');
  });

  test('no price: on request, and nothing about VAT', () => {
    const page = read({ choices: [choice(2, null)] });
    expect(page).toContain('Price on request');
    expect(page.join(' ')).not.toMatch(/0\.00|per box|VAT/);
  });

  test('a single box is not a choice', () => {
    expect(read()).toEqual(expect.arrayContaining(['Pick your box', 'or write to sales@example.com with the box you want.']));
    const one = read({ choices: [choice(1, 3.9)] });
    expect(one).toEqual(expect.arrayContaining(['Your box', 'This box fits your products.', 'or write to sales@example.com to say that this box suits you.']));
    expect(one.join(' ')).not.toMatch(/choose|pick/i);
  });

  test('a box with too many items to draw is not passed off as an empty one', () => {
    expect(read({}, [{ repeat: 1, items: [] }])).toContain('Too many items to draw them one by one.');
  });

  test('a size stays in one piece, whatever the name before it', () => {
    expect(read()).toContain('4 × Valve body, 30\u00a0×\u00a020\u00a0×\u00a020\u00a0cm');
  });

  test('from five products on, their numbers are there too', () => {
    const numbers = (count: number) => {
      const page = JSON.stringify(describePdf({ ...offer, order: order(1, Array.from({ length: count }, () => product('Kit'))) }, [drawn, drawn], 'x').content);
      return [...page.matchAll(/<circle [^>]*\/><text [^>]*>(\d+)<\/text>/g)].map(([, number]) => number);
    };
    expect(numbers(4)).toEqual([]);
    expect(numbers(5)).toEqual(['1', '2', '3', '4', '5']);
  });

  test('long figures and long names stay inside their column', () => {
    const page = (changes: Partial<Offer>) => describePdf({ ...offer, ...changes }, [drawn, drawn], 'x').content;
    const total = (price: number) => pieceWith(page({ choices: [choice(1, price)] }), `CHF\u00a0${price.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`);
    expect([total(9.5), total(10_000), total(100_000)]).toMatchObject([{ fontSize: 18, noWrap: true }, { fontSize: 15, noWrap: true }, { fontSize: 15, noWrap: true }]);
    const mark = (unit: Offer['unit'], length: number) => pieceWith(page({ unit, choices: [{ ...choice(1, 1), length: cm(length) }] }), { mm: `${length * 10}×400×400`, cm: `${length}×40×40`, in: '23.622×15.748×15.748' }[unit])?.fontSize;
    expect([mark('cm', 60), mark('mm', 60), mark('mm', 120), mark('in', 60)]).toEqual([30, 30, 20, 18]);
    const name = (text: string) => pieceWith(page({ order: order(1, [product(text)]) }), text)?.wordBreak;
    expect([name('A valve body with quite a long name'), name('ROHRLEITUNGSBEFESTIGUNGSSCHELLE')]).toEqual(['normal', 'break-all']);
  });

  test('in French, a single box is not a choice either', () => {
    expect(read({ language: 'fr', choices: [choice(1, 3.9)] })).toContain('ou écrivez à sales@example.com pour dire que cette boîte vous convient.');
  });
});

test('a font the server refused once is asked for again the next time', async () => {
  const answers = [503, 503, 503, 200, 200, 200];
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('a font', { status: answers.shift() })));
  await expect(makePdf(offer, [drawn, drawn], 'x')).rejects.toThrow(/archivo/);
  expect((await makePdf(offer, [drawn, drawn], 'x')).name).toBe('offer-261226-1.pdf');
  expect(answers).toEqual([]);
  vi.unstubAllGlobals();
});
