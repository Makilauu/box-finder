import { describe, expect, test } from 'vitest';
import { advance, BY_HAND, momentOf, READING, restOf } from './timeline.ts';

describe('a step', () => {
  test('comes in, waits, comes down, and leaves its outline behind', () => {
    expect(momentOf(2, 5)).toMatchObject({ step: 2, height: 1, coming: 1, outline: 1, landed: false });
    expect(momentOf(2.5, 5)).toMatchObject({ step: 2, height: 1, coming: 0, outline: 1, landed: false });
    const falling = momentOf(2.7, 5);
    expect(falling.height).toBeGreaterThan(0);
    expect(falling.height).toBeLessThan(1);
    expect(momentOf(2.901, 5)).toMatchObject({ step: 2, height: 0, landed: true });
    expect(momentOf(2.95, 5).outline).toBeCloseTo(0.5, 9);
    expect(momentOf(3, 5)).toMatchObject({ step: 3, coming: 1 });
  });

  test('after the last one, everything is in the box', () => {
    expect(momentOf(5, 5)).toMatchObject({ step: 5, finished: true });
    expect(momentOf(0, 0)).toMatchObject({ step: 0, finished: true });
    expect(momentOf(4.9999, 5).finished).toBe(false);
  });

  test('never goes through its place, and never climbs again', () => {
    const heights = Array.from({ length: 101 }, (_, i) => momentOf(1 + i / 100.001, 3)).map(({ height, coming }) => height + coming);
    expect(heights.every((height, i) => i === 0 || height <= heights[i - 1])).toBe(true);
    expect(Math.min(...heights)).toBe(0);
  });
});

describe('time', () => {
  const secondsBetween = (from: number, to: number, pace: typeof READING): number => {
    let progress = from;
    let frames = 0;
    for (; progress !== to; frames++) progress = advance(progress, 1 / 60, to, pace);
    return frames / 60;
  };

  test('reading leaves 3.4 seconds for each step, most of them to read the sentence', () => {
    expect(secondsBetween(0, 1, READING)).toBeCloseTo(3.4, 1);
    expect(secondsBetween(0, 4, READING)).toBeCloseTo(4 * 3.4, 1);
    expect(secondsBetween(0.2, 0.5, READING)).toBeGreaterThan(2);
  });

  test('one click goes from a step to the next in about a second', () => {
    expect(secondsBetween(0.5, 1.5, BY_HAND)).toBeCloseTo(1.1, 1);
  });

  test('going back takes as long as going forward', () => {
    expect(secondsBetween(1.5, 0.5, BY_HAND)).toBeCloseTo(secondsBetween(0.5, 1.5, BY_HAND), 1);
    expect(secondsBetween(3, 0, BY_HAND)).toBeCloseTo(3 * secondsBetween(1, 0, BY_HAND), 1);
  });

  test('a slow frame never goes past the end', () => {
    expect(advance(0.3, 60, 2, READING)).toBe(2);
    expect(advance(2.7, 60, 0.5, BY_HAND)).toBe(0.5);
    expect(advance(1, 0.1, 1, BY_HAND)).toBe(1);
  });
});

test('step n rests above its place, and one more is the end', () => {
  expect(restOf(1, 4)).toBe(0.5);
  expect(restOf(4, 4)).toBe(3.5);
  expect(restOf(5, 4)).toBe(4);
  expect(restOf(1, 0)).toBe(0);
});
