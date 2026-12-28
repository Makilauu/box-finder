import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { isPrintable, printable, printableContent } from './pdfLetters.ts';

/** The characters a TrueType font can draw, read from its "cmap" table. */
const lettersOf = (file: string): Set<number> => {
  const bytes = readFileSync(file);
  const tables = Array.from({ length: bytes.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const cmap = bytes.readUInt32BE((tables.find((at) => bytes.toString('latin1', at, at + 4) === 'cmap') as number) + 8);
  const letters = new Set<number>();
  for (let i = 0; i < bytes.readUInt16BE(cmap + 2); i++) {
    const at = cmap + bytes.readUInt32BE(cmap + 8 + i * 8);
    if (bytes.readUInt16BE(at) !== 4) continue;
    const segments = bytes.readUInt16BE(at + 6) / 2;
    for (let k = 0; k < segments; k++) {
      const [end, start] = [bytes.readUInt16BE(at + 14 + 2 * k), bytes.readUInt16BE(at + 16 + 2 * (segments + k))];
      for (let c = start; c <= end && c < 0xffff; c++) letters.add(c);
    }
  }
  return letters;
};

test('every letter let through exists in the three fonts', () => {
  const folder = 'src/assets/pdf-fonts';
  const fonts = readdirSync(folder).filter((name) => name.endsWith('.ttf')).map((name) => lettersOf(`${folder}/${name}`));
  expect(fonts).toHaveLength(3);
  const all = Array.from({ length: 0xd800 }, (_, code) => String.fromCharCode(code)).filter((sign) => sign >= ' ' && printable(sign) === sign && sign !== '?');
  expect(all.length).toBeGreaterThan(300);
  expect(all.filter((sign) => fonts.some((letters) => !letters.has(sign.charCodeAt(0))))).toEqual([]);
});

test('what the fonts lack is written another way, never lost', () => {
  expect(printable('12\u202f500 vis, Ø ≥ 5 → 10 Ω, №\u00a03, œuvre')).toBe('12\u00a0500 vis, Ø >= 5 -> 10 Ohm, No\u00a03, œuvre');
  expect(printable('Nguyễn, e\u0301te\u0301, ﬁn')).toBe('Nguyen, été, fin');
  expect(printable('Почта 📦?')).toBe('????? ??');
  expect(['Ø ≥ 5', 'Zoé?', 'Почта'].map(isPrintable)).toEqual([true, true, false]);
});

test('only the texts of a page are changed', () => {
  expect(printableContent({ stack: ['≥ 5', { text: ['→', { text: 'a', link: 'https://x/→' }], svg: '≥' }], margin: [0, 1] }))
    .toEqual({ stack: ['>= 5', { text: ['->', { text: 'a', link: 'https://x/→' }], svg: '≥' }], margin: [0, 1] });
});
