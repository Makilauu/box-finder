import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPlayback } from './playback.ts';

const start = (steps: number, reduced = false) => {
  const heard = { progress: [] as number[], ended: 0, drawings: 0 };
  const playback = createPlayback({
    onProgress: (progress) => heard.progress.push(progress),
    onEnd: () => heard.ended++,
    redraw: () => heard.drawings++,
  });
  playback.setReducedMotion(reduced);
  playback.load(steps);
  /** Lets the pictures follow each other, and says how many seconds it took. */
  const run = (most = 60): number => {
    let frames = 0;
    while (playback.advance(1 / 60) && frames < most * 60) frames++;
    return frames / 60;
  };
  return { playback, heard, run };
};

describe('going to a step', () => {
  test('moves there, says where it is, then rests', () => {
    const { playback, heard, run } = start(4);
    playback.show(0.5);
    playback.goTo(1.5);
    expect(run()).toBeCloseTo(1.1, 1);
    expect(playback.progress()).toBe(1.5);
    expect(heard.progress.at(-1)).toBe(1.5);
    expect(playback.advance(1)).toBe(false);
    expect(heard.ended).toBe(0);
  });

  test('a long way: straight to the last move, without packing everything again', () => {
    const { playback, run } = start(20);
    playback.goTo(15.5);
    expect(run()).toBeLessThan(0.6);
    expect(playback.progress()).toBe(15.5);
  });

  test('clicks during the movement: the last one wins', () => {
    const { playback, run } = start(5);
    playback.goTo(1.5);
    playback.advance(0.2);
    playback.goTo(2.5);
    run();
    expect(playback.progress()).toBe(2.5);
  });

  test('stays between the empty box and the full one', () => {
    const { playback, run } = start(3);
    playback.goTo(9);
    run();
    expect(playback.progress()).toBe(3);
    playback.show(-4);
    expect(playback.progress()).toBe(0);
  });
});

describe('reading', () => {
  test('goes to the end, says so once, and starts again from there', () => {
    const { playback, heard, run } = start(3);
    playback.show(0.5);
    playback.play();
    expect(playback.isPlaying()).toBe(true);
    expect(run()).toBeGreaterThan(2 * 3.4);
    expect(playback.progress()).toBe(3);
    expect(playback.isPlaying()).toBe(false);
    expect(heard.ended).toBe(1);
    playback.play();
    playback.advance(0.1);
    expect(playback.progress()).toBeLessThan(1);
  });

  test('twice as fast, and paused', () => {
    const [normal, fast] = [1, 2].map((speed) => {
      const { playback, run } = start(2);
      playback.play(speed);
      return run();
    });
    expect(normal / fast).toBeCloseTo(2, 1);
    const { playback } = start(2);
    playback.play();
    playback.advance(1);
    const before = playback.progress();
    playback.pause();
    expect(playback.advance(1)).toBe(false);
    expect(playback.progress()).toBe(before);
    expect(playback.isPlaying()).toBe(false);
  });
});

describe('with less motion', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('a step is shown at once', () => {
    const { playback } = start(4, true);
    playback.goTo(2.5);
    expect(playback.progress()).toBe(2.5);
    expect(playback.advance(1)).toBe(false);
  });

  test('reading shows one still picture after the other, then ends', () => {
    const { playback, heard } = start(3, true);
    playback.show(0.5);
    playback.play();
    vi.advanceTimersByTime(20_000);
    expect(heard.progress).toEqual([0.5, 1.5, 2.5, 3]);
    expect(heard.ended).toBe(1);
    expect(playback.isPlaying()).toBe(false);
  });

  test('nothing goes on after a pause', () => {
    const { playback, heard } = start(3, true);
    playback.play();
    playback.pause();
    const said = heard.progress.length;
    vi.advanceTimersByTime(20_000);
    expect(heard.progress).toHaveLength(said);
  });
});
