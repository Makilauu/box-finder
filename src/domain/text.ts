/** To compare or to file what people type: "Boîte" and "boite" are the same. */
export const withoutAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');

/** A text on one line, cut at `max`, without the invisible characters that hide or turn round what is written. Empty for anything else than a text. */
export const plainText = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max).replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}]+/gu, ' ').trim() : '';
