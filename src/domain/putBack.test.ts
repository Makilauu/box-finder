import { expect, test } from 'vitest';
import { putBack } from './putBack.ts';

const list = (ids: string) => [...ids].map((id) => ({ id }));
const back = (now: string, id: string, before: string) => putBack(list(now), { id }, list(before)).map((item) => item.id).join('');

test('an item goes back to its place, whatever came or left since', () => {
  expect(back('acd', 'b', 'abcd')).toBe('abcd');
  expect(back('cd', 'a', 'abcd')).toBe('acd'); // its neighbour has left too
  expect(back('acde', 'b', 'abcd')).toBe('abcde');
  expect(back('ac', 'd', 'abcd')).toBe('acd');
  expect(back('xy', 'b', 'abc')).toBe('xyb');
  expect(back('', 'b', 'abc')).toBe('b');
});
