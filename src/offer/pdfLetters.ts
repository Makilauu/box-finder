// The fonts of the PDF hold the letters of Europe, not every sign there is.
// What they lack would vanish from the page without a word.

/** What the three fonts can print. The tests compare it with their files. */
const KNOWN = /^[\n\u0020-\u007e\u00a0-\u017f\u0192\u01fa-\u021b\u1e80-\u1e85\u1e9e\u1ef2-\u1ef9\u2009\u2013\u2014\u2018-\u201a\u201c-\u201e\u2020\u2022\u2026\u2032\u2033\u2039\u203a\u2044\u20ac\u2122\u2191\u2193\u2212]$/u;

const INSTEAD: Record<string, string> = {
  '\u202f': '\u00a0', '\u2010': '-', '\u2011': '-', '\u2015': '\u2014', '≥': '>=', '≤': '<=', '≈': '~', '≠': '=/=', '→': '->', '←': '<-', '\u03a9': 'Ohm', '\u2126': 'Ohm', '✓': 'x', '✔': 'x',
};

/** The same text with the letters there are: "Ω" becomes "Ohm", "ế" becomes "e", and what has no equal becomes "?". */
export const printable = (text: string): string =>
  [...text.normalize('NFC')].map((sign) => {
    if (KNOWN.test(sign)) return sign;
    const other = INSTEAD[sign] ?? sign.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '');
    return [...other].every((letter) => KNOWN.test(letter)) ? other : '?';
  }).join('');

/** Is there a "?" where something else was written? */
export const isPrintable = (text: string): boolean => printable(text).split('?').length === text.split('?').length;

/** The same for all the texts of a page: a text, a list of them, or the parts that hold them. */
export const printableContent = <T>(content: T): T => {
  if (typeof content === 'string') return printable(content) as T;
  if (Array.isArray(content)) return content.map(printableContent) as T;
  if (typeof content !== 'object' || content === null) return content;
  const parts = Object.entries(content).map(([key, value]) => [key, ['text', 'stack', 'columns'].includes(key) ? printableContent(value) : value]);
  return Object.fromEntries(parts) as T;
};
