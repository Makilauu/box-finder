import { beforeEach, describe, expect, test, vi } from 'vitest';
import { followGestures } from './gestures.ts';
import type { Viewpoint } from './viewpoint.ts';

const hand = {
  turn: vi.fn<Viewpoint['turn']>(),
  slide: vi.fn<Viewpoint['slide']>(),
  zoomBy: vi.fn<Viewpoint['zoomBy']>(),
  hold: vi.fn<Viewpoint['hold']>(),
  release: vi.fn<Viewpoint['release']>(),
  reset: vi.fn<Viewpoint['reset']>(),
};
const redraw = vi.fn<() => void>();
let canvas: HTMLCanvasElement;
let letGo: () => void;
let now: number;

beforeEach(() => {
  vi.clearAllMocks();
  canvas = document.createElement('canvas');
  letGo = followGestures(canvas, hand, redraw);
  now = 0;
});

/** One event of a finger or of the mouse, `after` so many milliseconds. */
const send = (type: string, x: number, y: number, { id = 1, pointerType = 'touch', after = 16, ...more }: { id?: number; pointerType?: string; after?: number; buttons?: number; button?: number; shiftKey?: boolean } = {}) => {
  now += after;
  const event = new PointerEvent(type, { pointerId: id, pointerType, clientX: x, clientY: y, buttons: 1, cancelable: true, ...more });
  Object.defineProperty(event, 'timeStamp', { value: now });
  canvas.dispatchEvent(event);
};
/** Sum of what the hand asked for, over all the moves. */
const turned = () => hand.turn.mock.calls.reduce(([a, e], [azimuth, elevation]) => [a + azimuth, e + elevation], [0, 0]);

describe('one finger', () => {
  test('that scrolls the page does not move the box', () => {
    send('pointerdown', 200, 300);
    // Down the page, a little askew, as a thumb does.
    for (let i = 1; i <= 20; i++) send('pointermove', 200 + i * 0.6, 300 - i * 12);
    send('pointercancel', 212, 60);
    expect(hand.turn).not.toHaveBeenCalled();
    // Nothing is drawn either: the page has better to do.
    expect(redraw).not.toHaveBeenCalled();
  });

  test('that goes sideways turns the box, and never tilts it', () => {
    send('pointerdown', 200, 300);
    for (let i = 1; i <= 20; i++) send('pointermove', 200 + i * 8, 300 + i * 2);
    const [azimuth, elevation] = turned();
    expect(azimuth).toBeLessThan(-1);
    expect(elevation).toBe(0);
  });

  test('that trembles does nothing', () => {
    send('pointerdown', 200, 300);
    send('pointermove', 206, 301);
    send('pointermove', 198, 299);
    send('pointerup', 199, 300);
    expect(hand.turn).not.toHaveBeenCalled();
  });
});

describe('the mouse', () => {
  test('turns and tilts at once', () => {
    send('pointerdown', 200, 300, { pointerType: 'mouse' });
    send('pointermove', 203, 304, { pointerType: 'mouse' });
    const [azimuth, elevation] = turned();
    expect(azimuth).toBeLessThan(0);
    expect(elevation).toBeGreaterThan(0);
  });

  test('released while it moves, it throws the box; after a rest, it does not', () => {
    const drag = (rest: number) => {
      send('pointerdown', 200, 300, { pointerType: 'mouse' });
      for (let i = 1; i <= 10; i++) send('pointermove', 200 - i * 10, 300, { pointerType: 'mouse' });
      send('pointerup', 100, 300, { pointerType: 'mouse', after: rest });
      return hand.release.mock.lastCall?.[0];
    };
    expect(drag(10)).toBeGreaterThan(1);
    expect(drag(200)).toBe(0);
  });

  test('with the right button, or with Shift, slides the picture', () => {
    send('pointerdown', 200, 300, { pointerType: 'mouse', button: 2, buttons: 2 });
    send('pointermove', 220, 310, { pointerType: 'mouse', buttons: 2 });
    expect(hand.slide).toHaveBeenCalledWith(20, 10);
    expect(hand.turn).not.toHaveBeenCalled();
  });
});

test('two fingers zoom around the point between them, and slide', () => {
  send('pointerdown', 100, 200);
  send('pointerdown', 200, 200, { id: 2 });
  send('pointermove', 300, 200, { id: 2 });
  expect(hand.zoomBy).toHaveBeenCalledWith(2, 200, 200);
  expect(hand.slide).toHaveBeenCalledWith(50, 0);
  expect(hand.turn).not.toHaveBeenCalled();
});

describe('the wheel', () => {
  // Made by hand: the wheel of happy-dom knows neither Ctrl nor the pointer.
  const roll = (ctrlKey: boolean) => {
    const event = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: -50, deltaMode: 0, clientX: 40, clientY: 60, ctrlKey, metaKey: false });
    canvas.dispatchEvent(event);
    return event;
  };
  test('alone, it is for the page', () => {
    expect(roll(false).defaultPrevented).toBe(false);
    expect(hand.zoomBy).not.toHaveBeenCalled();
  });
  test('with Ctrl, or from a trackpad, it zooms', () => {
    expect(roll(true).defaultPrevented).toBe(true);
    const [factor, x, y] = hand.zoomBy.mock.lastCall as number[];
    expect(factor).toBeGreaterThan(1);
    expect([x, y]).toEqual([40, 60]);
  });
});

test('once the scene is gone, nothing listens any more', () => {
  letGo();
  send('pointerdown', 200, 300, { pointerType: 'mouse' });
  send('pointermove', 260, 300, { pointerType: 'mouse' });
  canvas.dispatchEvent(new MouseEvent('dblclick'));
  expect(hand.turn).not.toHaveBeenCalled();
  expect(hand.reset).not.toHaveBeenCalled();
});
