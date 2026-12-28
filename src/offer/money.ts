import { currencyIn } from '../domain/headings.ts';
import { parseNumber } from '../domain/measure.ts';
import type { Currency, Language } from '../domain/types.ts';

const SYMBOLS: Record<Currency, string> = { CHF: 'CHF', EUR: '€', USD: '$', GBP: '£' };

/** Highest price of one box, and smallest step: a ten-thousandth, since boxes are sold by the thousand. */
const MAX_PRICE = 100_000;
const STEPS = 10_000;

export type TypedPrice = { state: 'empty' } | { state: 'wrong' } | { state: 'ok'; price: number };

/** "3.90" "3,90" "CHF 3.90" "1'234.50" → a price. Anything unclear is wrong, never zero. In `currency`, "€3.90" is not a price of francs. */
export const readPrice = (text: string, currency?: Currency): TypedPrice => {
  const named = currencyIn(text);
  if (currency && named && named !== currency) return { state: 'wrong' };
  const clean = text.replace(/CHF|EUR|USD|GBP|Fr\.?|[€$£]/gi, '').trim();
  if (!clean) return text.trim() ? { state: 'wrong' } : { state: 'empty' };
  const value = parseNumber(clean);
  return value === null || value > MAX_PRICE ? { state: 'wrong' } : { state: 'ok', price: Math.round(value * STEPS) / STEPS };
};

/** The total of an order. Worked out in ten-thousandths, then rounded to the cent: 1 000 boxes at 0.625 make 625.00. */
export const total = (price: number, boxes: number): number => Math.round((Math.round(price * STEPS) * boxes) / (STEPS / 100)) / 100;

/** 1234.5 → "1,234.50" in English, "1’234.50" for francs in French, "1 234,50" for euros. */
const amount = (value: number, currency: Currency, language: Language): string => {
  const digits = Math.max(2, (/\.(\d+)$/.exec(String(value))?.[1] ?? '').length);
  const [whole, cents] = value.toFixed(Math.min(digits, 4)).split('.');
  const [group, point] = language === 'en' ? [',', '.'] : currency === 'CHF' ? ['’', '.'] : ['\u00a0', ','];
  return whole.replace(/\B(?=(\d{3})+$)/g, group) + point + cents;
};

/** "CHF 4.80", "€4.80" in English, "4,80 €" in French. The space never breaks at the end of a line. */
export const formatPrice = (value: number, currency: Currency, language: Language): string => {
  const written = amount(value, currency, language);
  if (currency === 'CHF') return `CHF\u00a0${written}`;
  return language === 'en' ? `${SYMBOLS[currency]}${written}` : `${written}\u00a0${SYMBOLS[currency]}`;
};

/** As one types it in a field: "3.90", "0.625". With the same point or comma as formatPrice(). */
export const typedPrice = (price: number | null | undefined, currency: Currency, language: Language): string => {
  if (price === null || price === undefined) return '';
  const text = String(price).includes('.') && (String(price).split('.')[1]?.length ?? 0) > 2 ? String(price) : price.toFixed(2);
  return language === 'fr' && currency !== 'CHF' ? text.replace('.', ',') : text;
};
