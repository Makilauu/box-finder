import { describe, expect, test } from 'vitest';
import { dot, type Triple } from '../drawing/maths.ts';
import { type Angle, axesOf, type Framing, frameTurned, frameView, type Picture, pointsToShow, type Subject, VIEW_ANGLES } from './camera.ts';

const DEGREE = Math.PI / 180;
const everyday: Subject = { box: { length: 60, width: 40, height: 40 }, top: 67, words: { front: 2.4, back: 2.4 } };
const long: Subject = { box: { length: 120, width: 30, height: 30 }, top: 55, words: { front: 2.4, back: 2.4 } };
const flat: Subject = { box: { length: 60, width: 40, height: 5 }, top: 17, words: { front: 2.4, back: 2.4 } };
/** The buttons lie over the right of the picture, except at the start: the box leaves them their corner. */
const desktop: Picture = { width: 640, height: 620, margins: (view) => ({ right: view === '3d' ? 40 : 100 }) };
const phone: Picture = { width: 390, height: 380, margins: () => ({}) };

/** The room left on each side by what must be seen, in pixels. Negative: something is cut. */
const roomAround = (subject: Subject, { width, height }: Picture, angle: Angle, framing: Framing, points = pointsToShow(subject, angle)) => {
  const { right, up } = axesOf(angle);
  const { box } = subject;
  const middle: Triple = [box.length / 2, box.height / 2, box.width / 2];
  const seen = points.map((point) => ({
    x: width / 2 + (dot(point, right) - dot(middle, right) - framing.x) * framing.scale,
    y: height / 2 - (dot(point, up) - dot(middle, up) - framing.y) * framing.scale,
  }));
  return {
    left: Math.min(...seen.map(({ x }) => x)),
    right: width - Math.max(...seen.map(({ x }) => x)),
    top: Math.min(...seen.map(({ y }) => y)),
    bottom: height - Math.max(...seen.map(({ y }) => y)),
  };
};

const everyAngle = Array.from({ length: 24 * 7 }, (_, i) => ({ azimuth: Math.floor(i / 7) * 15 * DEGREE, elevation: (i % 7) * 15 * DEGREE }));

describe('the three views', () => {
  test('show the whole box, as large as the picture allows', () => {
    for (const subject of [everyday, long, flat]) {
      for (const view of ['3d', 'top', 'front'] as const) {
        const { left, right, top, bottom } = roomAround(subject, phone, VIEW_ANGLES[view], frameView(subject, view, phone));
        expect(Math.min(left, right, top, bottom)).toBeCloseTo(0.03 * phone.width, 6);
        expect(left).toBeCloseTo(right, 6);
        expect(top).toBeCloseTo(bottom, 6);
      }
    }
  });

  test('leave their room to the buttons, and stay in the middle of the rest', () => {
    const large = { ...desktop, width: 720 };
    for (const view of ['3d', 'top', 'front'] as const) {
      const { left, right } = roomAround(everyday, large, VIEW_ANGLES[view], frameView(everyday, view, large));
      expect(left).toBeCloseTo(right - (view === '3d' ? 40 : 100), 6);
    }
  });
});

test('the flaps may reach above the buttons, the box itself never goes under them', () => {
  for (const subject of [everyday, long, flat]) {
    // A large window, and the narrowest one where the buttons lie over the picture.
    for (const width of [640, 400]) {
      const picture = { ...desktop, width };
      for (const azimuth of [30, 45, 60]) {
        const angle = { azimuth: azimuth * DEGREE, elevation: VIEW_ANGLES['3d'].elevation };
        const framing = azimuth === 45 ? frameView(subject, '3d', picture) : frameTurned(subject, angle, picture);
        const { length, width: depth, height } = subject.box;
        const corners = [0, length].flatMap((x) => [0, height].flatMap((y) => [0, depth].map((z): Triple => [x, y, z])));
        expect(roomAround(subject, picture, angle, framing, corners).right).toBeGreaterThan(111);
        expect(roomAround(subject, picture, angle, framing).left).toBeGreaterThan(11);
      }
    }
  }
});

describe('turned by hand', () => {
  test('nothing is cut, whatever the angle: corners, flaps, waiting items and the word on the ground', () => {
    for (const subject of [everyday, long, flat]) {
      for (const picture of [desktop, phone]) {
        for (const angle of everyAngle) {
          const { left, right, top, bottom } = roomAround(subject, picture, angle, frameTurned(subject, angle, picture));
          expect(Math.min(left, right, top, bottom)).toBeGreaterThan(11);
        }
      }
    }
  });

  test('far from the start, nothing goes under the buttons', () => {
    for (const angle of everyAngle.filter(({ azimuth }) => Math.abs(azimuth - 45 * DEGREE) > 40 * DEGREE)) {
      expect(roomAround(everyday, desktop, angle, frameTurned(everyday, angle, desktop)).right).toBeGreaterThan(110);
    }
  });

  test('nothing moves at the start, and the box never grows', () => {
    const rest = frameView(everyday, '3d', desktop);
    const start = frameTurned(everyday, VIEW_ANGLES['3d'], desktop);
    expect(start.scale).toBeCloseTo(rest.scale, 9);
    expect(start.x).toBeCloseTo(rest.x, 9);
    expect(start.y).toBeCloseTo(rest.y, 9);
    expect(everyAngle.every((angle) => frameTurned(everyday, angle, desktop).scale <= rest.scale)).toBe(true);
  });

  test('without a jump: half a degree never moves the picture by more than a few pixels', () => {
    for (const subject of [everyday, long]) {
      for (let azimuth = 0; azimuth < 360; azimuth += 0.5) {
        const [here, there] = [azimuth, azimuth + 0.5].map((a) => frameTurned(subject, { azimuth: a * DEGREE, elevation: 35 * DEGREE }, desktop));
        expect(Math.abs(here.x * here.scale - there.x * there.scale)).toBeLessThan(5);
        expect(Math.abs(here.y * here.scale - there.y * there.scale)).toBeLessThan(5);
        expect(Math.abs(here.scale / there.scale - 1)).toBeLessThan(0.02);
      }
    }
  });
});
