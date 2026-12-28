// What the headings of a list of boxes say: "Longueur intérieure (mm)",
// "N° article", "Prix HT en CHF". Each company has its own.
import { parseUnit } from './measure.ts';
import { withoutAccents } from './text.ts';
import { type Currency, type LengthUnit, SIDES, type Vat } from './types.ts';

export type Column = 'id' | 'name' | 'length' | 'width' | 'height' | 'size' | 'unit' | 'visible' | 'price' | 'currency';

const CURRENCIES: readonly [Currency, RegExp][] = [['CHF', /chf|(^|[^a-z])frs?\b/i], ['EUR', /eur|€/i], ['USD', /usd|\$/i], ['GBP', /gbp|£/i]];

/** The money a heading or a price names, if it does. */
export const currencyIn = (text: string): Currency | null => CURRENCIES.find(([, written]) => written.test(text))?.[0] ?? null;

const vatIn = (plain: string): Vat | null =>
  (/\b(ttc|incl|included|including|comprise?|inkl)\b/.test(plain) ? 'included' : /\b(ht|hors|excl|excluded|excluding|without|ex|exkl)\b/.test(plain) ? 'excluded' : null);

/** In a title, only whole words and signs count: "Tarif revendeur" does not speak of euros. */
const TITLE_CURRENCIES: readonly [Currency, RegExp][] = [['CHF', /\bchf\b/], ['EUR', /\b(eur|euros?)\b|€/], ['USD', /\busd\b|\$/], ['GBP', /\bgbp\b|£/]];
const TITLE_VAT: readonly [Vat, RegExp][] = [
  ['excluded', /\b(ht|(hors|excl|excluding|without) (tva|vat|taxes?)|(tva|vat) excluded)\b/],
  ['included', /\b(ttc|(incl|including) (tva|vat)|(tva|vat) (comprise|incluse|included))\b/],
];
const onlyOne = <T>(text: string, all: readonly [T, RegExp][]): T | null => {
  const named = all.filter(([, written]) => written.test(text));
  return named.length === 1 ? named[0][0] : null;
};

/** What the lines above the headings say of the prices. Two currencies there say nothing. */
export const moneyInTitle = (title: string): { currency: Currency | null; vat: Vat | null } => {
  const plain = withoutAccents(title).toLowerCase();
  return { currency: onlyOne(plain, TITLE_CURRENCIES), vat: onlyOne(plain.replace(/[^a-z]+/g, ' '), TITLE_VAT) };
};

/** Words around the one that counts: "Longueur utile de la boîte". */
const AROUND = new Set(['inside', 'inner', 'internal', 'interieur', 'interieure', 'interieures', 'int', 'utile', 'utiles', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'of', 'the', 'en', 'in', 'box', 'boite', 'boites', 'carton', 'cote']);

const SIDE_WORDS: readonly ['length' | 'width' | 'height' | 'depth', RegExp][] = [
  ['length', /^(length|longueur|long|l)$/], ['width', /^(width|largeur|larg|w)$/], ['height', /^(height|hauteur|haut|h)$/], ['depth', /^(depth|profondeur|prof|d|p)$/],
];
const PRICE = /\b(price|prix|tarif|pu|p u|pv)\b/;
/**
 * The only words the heading of a price may have, in brackets or not. With any
 * other, such as "supplier" or "d’achat", it may be what the seller pays: a
 * client must never see that. With a number, such as "for 1000", it is not the
 * price of one box. The column is then left out, and the screen says so.
 */
const WITH_PRICE = new Set(`price prix tarif pu pv p u unit unitaire per par each piece pce pc one une un a la l de du des en in of the box boite carton
  vente revente public client clients catalogue sale sales selling sell resale retail list liste chf fr frs eur euro euros usd gbp ht ttc hors taxe taxes tva vat mwst
  excl incl excluded included excluding including without with ex inkl exkl compris comprise`.split(/\s+/));
const FOR_SALE = /\b(vente|revente|public|clients?|conseille|sales?|selling|sell|resale|retail|pvc?)\b/;
const SIZE = /\b(sizes?|tailles?|dimensions?|dims?|cotes|format|l(ongueur|ength)? ?x ?(l(argeur)?|w(idth)?) ?x ?h(auteur|eight)?)\b/;
/** "Extérieur (mm)" and "Intérieur (mm)" side by side: the word alone means the sizes, unless another heading names them. */
const SIZE_ALONE = /^(inside|inner|internal|interieure?s?|int|outside|outer|external|exterieure?s?|externes?|ext|hors tout)$/;
/** "Pack size" says how many boxes one buys at a time. With a unit of length, as in "Pack size (mm)", it is a size. */
const PER_BUNDLE = /\b(pack|bundle|batch|lot) sizes?\b|\btailles? (du |de )?(pack|lot)\b/;
/** Not the room inside: the products would not go in. */
const OUTSIDE = /\b(ext|exterieure?s?|externes?|outer|outside|external|overall|hors tout|palettes?|pallets?)\b/;
const NAME = /\b(name|nom|ref|reference|sku|article|designation|description|code|box|boite|carton|item|part|product|produit|modele|model|type|libelle)\b/;

interface Heading {
  column: Column | 'depth' | 'outside' | null;
  unit: LengthUnit | null;
  currency: Currency | null;
  vat: Vat | null;
  /** The price of the clients, for sure. */
  forSale: boolean;
  /** "Intérieur", and nothing else: see SIZE_ALONE. */
  alone: boolean;
}

export const readHeading = (cell: string): Heading => {
  const plain = withoutAccents(cell).toLowerCase().replaceAll('×', 'x').replaceAll('_', ' ');
  const letters = plain.replace(/[^a-z]+/g, ' ');
  const outOfBrackets = plain.replace(/[([].*?[)\]]/g, ' ').replace(/[^a-z]+/g, ' ').trim();
  const words = outOfBrackets.replace(/ (mm|cm|in|po)$/, '');
  // "Length mm", "Length (mm)", "Longueur (intérieure, en mm)"
  const unit = parseUnit(outOfBrackets.slice(words.length)) ?? parseUnit(/([^\s()[\]]+)\s*[)\]]/.exec(plain)?.[1] ?? '');
  const vat = vatIn(letters);
  const currency = currencyIn(plain);
  // "Prix de vente", or "Vente HT" without the word for a price. "Client" alone says nothing of a price.
  const forSale = FOR_SALE.test(letters) && (PRICE.test(letters) || vat !== null || currency !== null);
  const heading = { unit, currency, vat, forSale, alone: SIZE_ALONE.test(words) };
  const is = (column: Heading['column']): Heading => ({ ...heading, column });
  const inside = (column: Heading['column']): Heading => is(OUTSIDE.test(letters) ? 'outside' : column);

  if (/^(id|identifiant)$/.test(words)) return is('id');
  if (/^units?$|^unites?$/.test(words)) return is('unit');
  if (/^(visible|used?|in use|utilisee?|a utiliser|actif|active)$/.test(words)) return is('visible');
  if (/^(code )?(devise|monnaie|currency)\b|\bcurrency( code)?$/.test(words)) return is('currency');
  const left = words.split(' ').filter((word) => !AROUND.has(word));
  // "L int.": here the letter is the side, not an article.
  const [only, ...others] = left.length > 0 ? left : /\b[ld]\b/.exec(words) ?? [''];
  const side = others.length === 0 && SIDE_WORDS.find(([, written]) => written.test(only));
  if (side) return inside(side[0]);
  if (PRICE.test(words) || forSale) return is(isPriceOfOne(plain) ? 'price' : null);
  if (PER_BUNDLE.test(words) && !unit) return is(null);
  if (SIZE.test(words) || heading.alone) return inside('size');
  return is(NAME.test(words) ? 'name' : null);
};

const isPriceOfOne = (plain: string): boolean =>
  !/\d/.test(plain.replace(/\b20\d\d\b/g, '')) && plain.split(/[^a-z]+/).filter(Boolean).every((word) => WITH_PRICE.has(word));

/** One heading alone may be unclear, not the whole line: "L, l, H" is length, width, height, and a depth is the side that has no name yet. */
export const columnsOf = (headings: readonly Heading[]): (Column | null)[] => {
  // Next to a price for sale, one that does not say so may be what the seller pays.
  const sold = headings.some(({ forSale }) => forSale);
  const named = headings.some(({ column, alone }) => column === 'size' && !alone) || SIDES.every((side) => headings.some(({ column }) => column === side));
  const columns = headings.map(({ column, forSale, alone }) =>
    (column === 'outside' || (column === 'price' && sold && !forSale) || (column === 'size' && alone && named) ? null : column));
  const missing = SIDES.filter((side) => !columns.includes(side));
  const second = columns.indexOf('length', columns.indexOf('length') + 1);
  if (missing[0] === 'width' && !columns.includes('depth') && second > 0) columns[second] = 'width';
  return columns.map((column, i): Column | null => {
    const known = column === 'depth' ? (missing.length === 1 ? missing[0] : null) : column;
    return known !== null && columns.indexOf(column) < i ? null : known; // the first of its kind counts
  });
};

/**
 * Two lines of headings as one: "Inside sizes (mm)" above "Length, Width,
 * Height" makes "Length (Inside sizes (mm))". A heading of the first line goes
 * on until the next one. That of the sizes says nothing of the other columns.
 */
export const joinHeadings = (above: readonly string[], below: readonly string[]): string[] => {
  let group = '';
  return Array.from({ length: Math.max(above.length, below.length) }, (_, i) => {
    group = above[i] || group;
    if (!below[i]) return above[i] ?? '';
    const isSide = SIDE_WORDS.some(([side]) => side === readHeading(below[i]).column);
    return group && (isSide || !namesSizes(group)) ? `${below[i]} (${group})` : below[i];
  });
};

/** "Dimensions", inside or outside, also in the middle of a title: "Tarif 2026, dimensions extérieures en mm". */
export const namesSizes = (heading: string): boolean =>
  ['size', 'outside'].includes(readHeading(heading).column ?? '') || SIZE.test(withoutAccents(heading).toLowerCase());
