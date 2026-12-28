// From the mouse, the fingers and the wheel to the movements of the box.
import { clamp, mix } from '../drawing/maths.ts';
import type { Viewpoint } from './viewpoint.ts';

const TURN = 0.016; // radians per pixel: the box follows the hand
const TILT = 0.007;

interface Point {
  x: number;
  y: number;
  /** In milliseconds. */
  time: number;
}

type Hand = Pick<Viewpoint, 'turn' | 'slide' | 'zoomBy' | 'hold' | 'release' | 'reset'>;

/** Listens to the picture until the function it returns is called. `redraw`: something may have moved. */
export const followGestures = (canvas: HTMLCanvasElement, hand: Hand, redraw: () => void): (() => void) => {
  /** What touches the picture, by identifier. The mouse counts as one finger. */
  const fingers = new Map<number, Point>();
  /** Where a finger has landed, as long as nobody knows whether it scrolls the page or turns the box. */
  let undecided: Point | null = null;
  let speed = 0;

  const pointOf = (event: PointerEvent): Point => {
    const { left, top } = canvas.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top, time: event.timeStamp };
  };

  const pinch = (before: Point, now: Point, other: Point): void => {
    const distance = ({ x, y }: Point): number => Math.hypot(x - other.x, y - other.y);
    const [from, to] = [distance(before), distance(now)];
    if (from > 8 && to > 8) hand.zoomBy(to / from, (now.x + other.x) / 2, (now.y + other.y) / 2);
    hand.slide((now.x - before.x) / 2, (now.y - before.y) / 2);
  };

  /** A finger turns the box once it has gone clearly sideways. Until then, it may be scrolling the page. */
  const mayTurn = (now: Point): boolean => {
    if (undecided) {
      const [aside, along] = [Math.abs(now.x - undecided.x), Math.abs(now.y - undecided.y)];
      if (aside < 10 || aside < 1.2 * along) return false;
      undecided = null;
    }
    return true;
  };

  const turn = (before: Point, now: Point, isFinger: boolean): void => {
    const azimuth = (before.x - now.x) * TURN;
    // A finger never tilts the box: up and down is for the page.
    hand.turn(azimuth, isFinger ? 0 : (now.y - before.y) * TILT);
    speed = mix(speed, azimuth / (Math.max(1, now.time - before.time) / 1000), 0.5);
  };

  const listening = new AbortController();
  const on = <Type extends keyof HTMLElementEventMap>(type: Type, react: (event: HTMLElementEventMap[Type]) => void): void =>
    canvas.addEventListener(type, react, { signal: listening.signal, passive: false });

  on('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button > 2) return;
    const point = pointOf(event);
    fingers.set(event.pointerId, point);
    undecided = event.pointerType === 'mouse' ? null : point;
    speed = 0;
    hand.hold();
    canvas.style.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The finger is already gone.
    }
  });
  on('pointermove', (event) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const now = pointOf(event);
    fingers.set(event.pointerId, now);
    const [other] = [...fingers].filter(([id]) => id !== event.pointerId).map(([, point]) => point);
    if (other) pinch(before, now, other);
    else if (event.buttons === 2 || event.shiftKey) hand.slide(now.x - before.x, now.y - before.y);
    else if (mayTurn(now)) turn(before, now, event.pointerType !== 'mouse');
    else return;
    redraw();
  });
  on('pointerup', (event) => {
    const last = fingers.get(event.pointerId);
    fingers.delete(event.pointerId);
    canvas.style.cursor = 'grab';
    // Let go in full swing, the box glides on. After a rest, it stays where it has been put.
    if (last && fingers.size === 0) hand.release(event.timeStamp - last.time > 60 ? 0 : speed);
    // The finger that stays after a pinch has to say again what it wants.
    if (event.pointerType !== 'mouse') undecided = [...fingers.values()][0] ?? null;
    redraw();
  });
  on('pointercancel', (event) => {
    fingers.delete(event.pointerId);
    canvas.style.cursor = 'grab';
  });
  on('mousedown', (event) => event.preventDefault());
  on('contextmenu', (event) => event.preventDefault());
  on('dblclick', () => {
    hand.reset();
    redraw();
  });

  // One finger up or down scrolls the page (touch-action: pan-y). Two fingers belong to the box.
  for (const type of ['touchstart', 'touchmove'] as const) {
    on(type, (event) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    });
  }
  // The wheel scrolls the page. With Ctrl, which is what a trackpad sends for a pinch, it zooms.
  on('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const { left, top } = canvas.getBoundingClientRect();
    const factor = Math.exp(-event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 0.05 : 0.008));
    hand.zoomBy(clamp(factor, 0.6, 1.7), event.clientX - left, event.clientY - top);
    redraw();
  });

  return () => listening.abort();
};
