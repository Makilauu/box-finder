import { describe, expect, test } from 'vitest';
import { toUnits } from '../packing/units.ts';
import { parseCount, parseGap, parseLength, parseNumber, parseUnit, splitSizes } from './measure.ts';

const cm = (value: number) => toUnits(value, 'cm');

describe('numbers as people type them', () => {
  test.each([
    ['12,5', 12.5], ['12.5', 12.5], [' 30 ', 30], ['.5', 0.5], ['0,75', 0.75], ['1 200', 1200], ['1\u202f200,5', 1200.5],
    ["1'200", 1200], ['3 15/16', 3.9375], ['1/2', 0.5], ['12.', 12],
  ])('%s is read', (text, value) => expect(parseNumber(text)).toBe(value));

  test.each(['', 'abc', '1,234.5', '1.2.3', '30 x 20', '-5', '1/0', '1e3', '12 5'])('"%s" is refused, not guessed', (text) =>
    expect(parseNumber(text)).toBeNull());
});

describe('lengths', () => {
  test('without a unit, the one of the app', () => {
    expect(parseLength('12,5', 'cm')).toBe(cm(12.5));
    expect(parseLength('300', 'mm')).toBe(cm(30));
  });
  test('a unit written in the field wins', () => {
    expect(parseLength('300 mm', 'cm')).toBe(cm(30));
    expect(parseLength('300mm', 'in')).toBe(cm(30));
    expect(parseLength('10 in', 'cm')).toBe(cm(25.4));
    expect(parseLength('10"', 'cm')).toBe(cm(25.4));
    expect(parseLength('3 15/16 in', 'cm')).toBe(toUnits(3.9375, 'in'));
    expect(parseLength('40 cm.', 'mm')).toBe(cm(40));
  });
  test('zero, unknown units and the length of a street are refused', () => {
    for (const text of ['0', '0,0', '12 kg', '30 x 20 x 10', '', 'cm', '20000']) expect(parseLength(text, 'cm')).toBeNull();
  });
  test('1,200 mm may be a thousand or one: refused. Thousandths only exist in inches', () => {
    for (const text of ['1,200', '1.200', '12,500 mm']) expect(parseLength(text, 'mm')).toBeNull();
    expect(parseLength('1 200', 'mm')).toBe(cm(120));
    expect(parseLength('0,125', 'mm')).toBe(cm(0.0125));
    expect(parseLength('11,811', 'in')).toBe(toUnits(11.811, 'in'));
  });
  test('an empty gap is no gap', () => {
    expect(parseGap('', 'cm')).toBe(0);
    expect(parseGap('0,0', 'cm')).toBe(0);
    expect(parseGap('3 mm', 'cm')).toBe(cm(0.3));
    expect(parseGap('x', 'cm')).toBeNull();
  });
  test('units in both languages', () => {
    expect(['cm', 'MM', 'Pouces', 'inches', 'centimètres', 'cm.'].map(parseUnit)).toEqual(['cm', 'mm', 'in', 'in', 'cm', 'cm']);
    expect(['', 'm', 'kg', 'ft'].map(parseUnit)).toEqual([null, null, null, null]);
  });
});

test('quantities are whole numbers from 1 to a million', () => {
  expect(['4', '1 000', '1000000'].map(parseCount)).toEqual([4, 1000, 1_000_000]);
  expect(['0', '1,5', '-1', '', '1000001', 'dix'].map(parseCount)).toEqual([null, null, null, null, null, null]);
});

test('a comma in a quantity separates thousands: 1,000 is never read as one', () => {
  expect(['1,000', '1.000', "1'000", '12,500', '1,000,000'].map(parseCount)).toEqual([1000, 1000, 1000, 12_500, 1_000_000]);
  expect(['1,0', '1,00', '1,0000', '2.50'].map(parseCount)).toEqual([null, null, null, null]);
});

test('three sizes pasted at once', () => {
  expect(splitSizes('30 x 20 x 10')).toEqual(['30', '20', '10']);
  expect(splitSizes('30×20,5×10 cm')).toEqual(['30 cm', '20,5 cm', '10 cm']);
  expect(splitSizes('300 X 200 X 100 mm')).toEqual(['300 mm', '200 mm', '100 mm']);
  expect(splitSizes('30 x 20')).toBeNull();
  expect(splitSizes('30')).toBeNull();
});

test('pasted in fields that have a unit, only another unit is written', () => {
  expect(splitSizes('30 x 20,5 x 10 cm', 'cm')).toEqual(['30', '20,5', '10']);
  expect(splitSizes('12" x 8" x 3 1/2"', 'in')).toEqual(['12', '8', '3 1/2']);
  expect(splitSizes('300×200×100 mm', 'cm')).toEqual(['300 mm', '200 mm', '100 mm']);
  expect(splitSizes('300 x 200 x 100', 'mm')).toEqual(['300', '200', '100']);
  for (const text of ['Filter x 2 x 3', '1,200 x 800 x 600 mm']) expect(splitSizes(text, 'mm')).toBeNull();
});
