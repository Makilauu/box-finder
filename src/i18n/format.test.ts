import { expect, test } from 'vitest';
import { toUnits } from '../packing/units.ts';
import { addDays, formatDay, formatFill, formatLength, formatLitres, formatMark, formatNumber, formatSize, litres, today } from './format.ts';

const cm = (value: number) => toUnits(value, 'cm');
const box = { length: cm(50.3), width: cm(35.7), height: cm(49.1) };

test('sizes, in the unit and with the decimal sign of the reader', () => {
  expect(formatMark(box, 'cm', 'en')).toBe('50.3×35.7×49.1');
  expect(formatMark(box, 'cm', 'fr')).toBe('50,3×35,7×49,1');
  expect(formatMark(box, 'mm', 'en')).toBe('503×357×491');
  expect(formatSize({ length: cm(120), width: cm(80), height: cm(1200) }, 'cm', 'en')).toBe('120 × 80 × 1200 cm');
  expect(formatLength(toUnits(3.9375, 'in'), 'in', 'en')).toBe('3.938');
  const inches = { length: toUnits(12, 'in'), width: toUnits(8, 'in'), height: toUnits(8, 'in') };
  expect([formatSize(inches, 'in', 'en'), formatSize(inches, 'in', 'fr')]).toEqual(['12 × 8 × 8 in', '12 × 8 × 8 po']);
});

test('a box is never said to be full or empty when it is not quite', () => {
  expect([0, 0.001, 0.5, 0.9375, 0.996, 1].map((fill) => formatFill(fill, 'en'))).toEqual(['0%', '1%', '50%', '94%', '99%', '100%']);
  expect(formatFill(0.94, 'fr')).toBe('94\u00a0%');
});

test('litres', () => {
  expect(litres({ length: cm(60), width: cm(40), height: cm(40) })).toBe(96);
  expect([0.25, 9.96, 33.75, 1234.5].map((value) => formatLitres(value, 'en'))).toEqual(['0.3', '10', '34', '1,235']);
});

test('days are written out, in order, and survive the ends of months', () => {
  expect(formatDay('2026-12-26', 'en')).toBe('26\u00a0December 2026');
  expect(formatDay('2027-01-01', 'fr')).toBe('1er\u00a0janvier 2027');
  expect(formatDay('2027-01-11', 'fr')).toBe('11\u00a0janvier 2027');
  expect(addDays('2026-12-26', 30)).toBe('2027-01-25');
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  expect(today(new Date(2026, 11, 26, 23, 59))).toBe('2026-12-26');
});

test('numbers', () => {
  expect(formatNumber(1234.5, 'en')).toBe('1,234.5');
  expect(formatNumber(1234.5, 'fr').replace(/\s/g, ' ')).toBe('1 234,5');
});
