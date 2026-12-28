// The offer on paper, A4. Loaded only when someone asks for a PDF: the library
// is the largest file of the app.
import type * as PdfMake from 'pdfmake/build/pdfmake.min';
import type { Column, Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import boldFont from '../assets/pdf-fonts/archivo-bold.ttf?url';
import markFont from '../assets/pdf-fonts/archivo-mark.ttf?url';
import regularFont from '../assets/pdf-fonts/archivo-regular.ttf?url';
import { withoutAccents } from '../domain/text.ts';
import { shapesToSvg } from '../drawing/boxDrawing.ts';
import { type Contents, drawGroup, groupScale } from '../drawing/groupDrawing.ts';
import { INK, NUMBERED_FROM, patternOf } from '../drawing/patterns.ts';
import { qrPath } from '../drawing/qr.ts';
import { patternDefs, skinOf } from '../drawing/skins.ts';
import { common, nameOf } from '../i18n/common.ts';
import { formatDay, formatNumber, formatSize, lowerFirst } from '../i18n/format.ts';
import { texts } from '../i18n/language.tsx';
import type { Offer } from '../links/offerLink.ts';
import { describeChoice, drawingNote, offerTexts, smallPrint } from './offerTexts.ts';
import { isPrintable, printableContent } from './pdfLetters.ts';

const pdfTexts = texts(
  {
    scan: 'Scan it to answer online',
    open: 'Click here to answer online',
    or: (email: string, choices: number) => `or write to ${email} ${choices === 1 ? 'to say that this box suits you' : 'with the box you want'}.`,
    page: (n: number, of: number) => `Page ${n} of ${of}`,
    file: (reference: string) => `offer-${reference}.pdf`,
  },
  {
    scan: 'Scannez pour répondre en ligne',
    open: 'Cliquez ici pour répondre en ligne',
    or: (email: string, choices: number) => `ou écrivez à ${email} ${choices === 1 ? 'pour dire que cette boîte vous convient' : 'en indiquant la boîte voulue'}.`,
    page: (n: number, of: number) => `Page ${n} sur ${of}`,
    file: (reference: string) => `offre-${reference}.pdf`,
  },
);

const MM = 72 / 25.4;
const PAGE = { width: 210 * MM, height: 297 * MM, side: 44, top: 40, bottom: 44 };
const INNER = PAGE.width - 2 * PAGE.side;
const DRAWING = { width: 210, height: 118 };
/** Large enough to be read on paper by any phone, even for a long offer. */
const QR_SIZE = 40 * MM;

const svg = (width: number, height: number, inside: string, box = `0 0 ${width} ${height}`): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${inside}</svg>`;

/** A word that may be wider than half the page: it is cut rather than printed over the margin. */
const LONG_WORD = /\S{25}/;

const rule = (thick = 1): Content => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: INNER, y2: 0, lineWidth: thick, lineColor: INK }] });

/** Marks fine enough for drawings this small. */
const FINE = 0.5;

/** The same rectangle as in Swatch.tsx, with the number of the product when there are many. */
const swatch = (product: number, numbered: boolean): Column => {
  const fill = patternOf(product).name === 'solid' ? INK : skinOf(product).faces[0];
  const left = numbered ? 11 : 0;
  const number = numbered ? shapesToSvg([{ kind: 'number', x: 8, y: 8, r: 7, text: String(product + 1) }]) : '';
  const drawing = svg(left + 22, 16, `<defs>${patternDefs(FINE)}</defs><rect x="${left + 1}" y="1.5" width="20" height="13" fill="${fill}" stroke="${INK}" stroke-width="1.6"/>${number}`);
  // In a stack: a drawing alone in a column is stretched to its width.
  return { width: left + 30, stack: [{ svg: drawing, width: left + 20 }] };
};

/** What the file says and where. Kept apart from the library, so that tests can read it. */
export const describePdf = (offer: Offer, contents: readonly Contents[], address: string): TDocumentDefinitions => {
  const { language, unit } = offer;
  const t = { ...offerTexts[language], ...pdfTexts[language] };
  const words = common[language];
  const scale = Math.min(...offer.choices.map((choice, i) => groupScale(choice, contents[i] ?? [], DRAWING)));
  const qr = qrPath(address);
  const title = t.title(offer.choices.length);

  const rows = offer.choices.map((choice, i): Content => {
    const says = describeChoice(offer, choice);
    const note = drawingNote(offer, contents[i] ?? []);
    const drawing = drawGroup(choice, contents[i] ?? [], { ...DRAWING, maxScale: scale, line: 1.4 });
    return {
      unbreakable: true,
      stack: [
        {
          columns: [
            {
              width: DRAWING.width,
              stack: [
                { svg: svg(DRAWING.width, DRAWING.height, `<defs>${patternDefs(FINE)}</defs>${shapesToSvg(drawing)}`) },
                ...(note ? [{ text: note, alignment: 'center', fontSize: 9, margin: [0, 0, 0, 2] }] : []),
              ],
            },
            {
              width: '*', margin: [12, 34, 0, 0],
              stack: [
                { text: says.mark, font: 'Mark', fontSize: says.mark.length > 18 ? 18 : says.mark.length > 11 ? 20 : 30, lineHeight: 0.9 },
                ...(says.name ? [{ text: says.name, bold: true, fontSize: 10 }] : []),
                { text: says.summary, bold: true, fontSize: 10, margin: [0, 2, 0, 0] },
              ],
            },
            {
              width: 128, margin: [0, 38, 0, 0], alignment: 'right',
              stack: [
                { text: says.total, bold: true, fontSize: says.total.length > 14 ? 13 : says.total.length > 12 ? 15 : 18, noWrap: true },
                ...(says.forBoxes ? [{ text: says.forBoxes, fontSize: 10 }] : []),
                ...(says.perBox ? [{ text: says.perBox, fontSize: 10 }] : []),
              ],
            },
          ],
        },
        rule(),
      ],
    } as Content;
  });

  const numbered = offer.order.products.length >= NUMBERED_FROM;
  const products = offer.order.products.map((product, i): Content => ({
    columns: [
      swatch(i, numbered),
      {
        width: '*',
        text: [
          { text: `${formatNumber(product.quantity, language, 0)} × `, bold: true },
          { text: nameOf(product.name, i, words), wordBreak: LONG_WORD.test(product.name) ? 'break-all' : 'normal' },
          // A size stays on one line.
          `, ${formatSize(product, unit, language).replaceAll(' ', '\u00a0')}`,
        ],
      },
    ],
    margin: [0, 0, 8, 5],
  }) as Content);
  const half = Math.ceil(products.length / 2);

  return {
    pageSize: 'A4',
    pageMargins: [PAGE.side, PAGE.top, PAGE.side, PAGE.bottom],
    info: { title: [t.offer(offer.reference, ''), offer.company].filter(Boolean).join(', '), author: offer.company || 'Box Finder', creator: 'Box Finder' },
    defaultStyle: { font: 'Archivo', fontSize: 11, color: INK, lineHeight: 1.15 },
    footer: (current, count) => (count > 1 ? { text: t.page(current, count), alignment: 'right', fontSize: 9, margin: [0, 14, PAGE.side, 0] } : null),
    content: [
      {
        columns: [
          { width: '*', text: offer.company, bold: true, fontSize: 15 },
          {
            width: 'auto', alignment: 'right', fontSize: 10,
            text: [
              t.offer(offer.reference, offer.client),
              [formatDay(offer.date, language), offer.validUntil && lowerFirst(t.validUntil(formatDay(offer.validUntil, language)))].filter(Boolean).join(', '),
            ].join('\n'),
          },
        ],
      },
      { text: title, font: 'Mark', fontSize: Math.min(66, 1200 / title.length), lineHeight: 0.9, margin: [0, 12, 0, 6] },
      { text: t.intro(offer.choices.length), bold: true, fontSize: 13, margin: [0, 0, 0, 10] },
      ...(offer.note ? [{ text: offer.note, margin: [0, 0, 0, 10] } as Content] : []),
      rule(2),
      ...rows,
      {
        stack: [
          { text: t.products, bold: true, fontSize: 11, margin: [0, 14, 0, 7] },
          products.length > 3 ? { columns: [{ width: '*', stack: products.slice(0, half) }, { width: '*', stack: products.slice(half) }] } : { stack: products },
          ...(offer.order.shipments > 1 ? [{ text: t.shipments(formatNumber(offer.order.shipments, language, 0)), bold: true }] : []),
        ],
        unbreakable: products.length < 24,
      },
      {
        unbreakable: true, margin: [0, 14, 0, 0],
        stack: [
          rule(2),
          {
            margin: [0, 12, 0, 0],
            columns: [
              ...(qr ? [{ width: QR_SIZE, svg: svg(QR_SIZE, QR_SIZE, `<path d="${qr.path}" fill="${INK}"/>`, `0 0 ${qr.side} ${qr.side}`) }] : []),
              {
                width: '*', margin: qr ? [16, 18, 0, 0] : 0,
                stack: [
                  { text: qr ? t.scan : t.open, bold: true, fontSize: 14, link: address },
                  ...(offer.email ? [{ text: t.or(offer.email, offer.choices.length), margin: [0, 3, 0, 0] } as Content] : []),
                  { text: smallPrint(offer), margin: [0, 3, 0, 0] },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
};

const base64 = async (url: string): Promise<string> => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url); // the page of an error is not a font
  const bytes = new Uint8Array(await answer.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

let ready: Promise<typeof PdfMake> | null = null;

const loadLibrary = () => {
  ready ??= (async () => {
    const [{ default: pdfMake }, regular, bold, mark] = await Promise.all([
      import('pdfmake/build/pdfmake.min'), base64(regularFont), base64(boldFont), base64(markFont),
    ]);
    pdfMake.addVirtualFileSystem({ 'regular.ttf': regular, 'bold.ttf': bold, 'mark.ttf': mark });
    pdfMake.addFonts({
      Archivo: { normal: 'regular.ttf', bold: 'bold.ttf', italics: 'regular.ttf', bolditalics: 'bold.ttf' },
      Mark: { normal: 'mark.ttf', bold: 'mark.ttf', italics: 'mark.ttf', bolditalics: 'mark.ttf' },
    });
    return pdfMake;
  })();
  ready.catch(() => { ready = null; }); // try again next time
  return ready;
};

/** The PDF, and a name for the file. `contents`: how each choice is packed, in the order of the choices. `complete`: false when some letters could not be printed. */
export const makePdf = async (offer: Offer, contents: readonly Contents[], address: string): Promise<{ file: Blob; name: string; complete: boolean }> => {
  const pdfMake = await loadLibrary();
  const page = describePdf(offer, contents, address);
  const file = await pdfMake.createPdf({ ...page, content: printableContent(page.content) }).getBlob();
  const safe = withoutAccents(offer.reference || offer.date).replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  const typed = [offer.company, offer.client, offer.note, offer.reference, ...offer.choices.map((choice) => choice.name), ...offer.order.products.map((product) => product.name)];
  return { file, name: pdfTexts[offer.language].file(safe || offer.date), complete: typed.every(isPrintable) };
};
