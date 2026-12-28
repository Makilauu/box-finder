import { describe, expect, test } from 'vitest';
import { frameTurned, frameView, type Picture, type SceneView, type Subject, VIEW_ANGLES } from './camera.ts';
import { createViewpoint } from './viewpoint.ts';

const box: Subject = { box: { length: 60, width: 40, height: 40 }, top: 67, words: { front: 2.4, back: 2.4 } };
const picture: Picture = { width: 640, height: 620, margins: (view) => ({ right: view === '3d' ? 40 : 100 }) };
const QUARTER = Math.PI / 4;

const start = (reduced = false) => {
  const views: (SceneView | 'free')[] = [];
  const viewpoint = createViewpoint({ picture, onView: (view) => views.push(view) });
  viewpoint.setReducedMotion(reduced);
  viewpoint.load(box);
  const run = (): number => {
    let frames = 0;
    while (viewpoint.advance(1 / 60) && frames < 600) frames++;
    return frames / 60;
  };
  /** Where a point of the picture is in the box, in the plane of the screen. */
  const under = (x: number, y: number) => {
    const look = viewpoint.look();
    return [look.x + (x - picture.width / 2) / look.scale, look.y - (y - picture.height / 2) / look.scale];
  };
  return { viewpoint, views, run, under };
};

describe('the three views', () => {
  test('the box is first seen from its corner, and nothing moves', () => {
    const { viewpoint } = start();
    expect(viewpoint.look()).toMatchObject({ ...VIEW_ANGLES['3d'], ...frameView(box, '3d', picture), zoom: 1 });
    expect(viewpoint.advance(1)).toBe(false);
  });

  test('a view is reached in half a second, exactly, and the zoom is forgotten', () => {
    const { viewpoint, views, run } = start();
    viewpoint.zoomBy(3);
    viewpoint.slide(40, 10);
    viewpoint.setView('top');
    expect(run()).toBeCloseTo(0.5, 1);
    expect(viewpoint.look()).toMatchObject({ ...VIEW_ANGLES.top, ...frameView(box, 'top', picture), zoom: 1 });
    expect(views).toEqual(['top']);
  });

  test('after several turns, the way back is the shortest one', () => {
    const { viewpoint, run } = start();
    for (let i = 0; i < 9; i++) viewpoint.turnBy(QUARTER);
    run();
    const before = viewpoint.look().azimuth;
    viewpoint.setView('3d');
    run();
    expect(Math.abs(viewpoint.look().azimuth - before)).toBeCloseTo(QUARTER, 9);
  });

  test('with less motion, it is there at the next picture', () => {
    const { viewpoint } = start(true);
    viewpoint.setView('front');
    expect(viewpoint.advance(1 / 60)).toBe(false);
    expect(viewpoint.look()).toMatchObject({ ...VIEW_ANGLES.front, zoom: 1 });
  });
});

describe('turning', () => {
  test('by hand: at once, and between the ground and straight above', () => {
    const { viewpoint, views } = start();
    viewpoint.turn(0.2, 0.1);
    viewpoint.advance(1 / 60);
    expect(viewpoint.look().azimuth).toBeCloseTo(VIEW_ANGLES['3d'].azimuth + 0.2, 9);
    viewpoint.turn(0, 9);
    viewpoint.advance(1 / 60);
    expect(viewpoint.look().elevation).toBe(Math.PI / 2);
    viewpoint.turn(0, -9);
    viewpoint.advance(1 / 60);
    expect(viewpoint.look().elevation).toBe(0);
    expect(views).toEqual(['free']);
  });

  test('with the buttons: clicks add up, and the box is framed for its new angle', () => {
    const { viewpoint, run } = start();
    viewpoint.turnBy(QUARTER);
    viewpoint.advance(0.1);
    viewpoint.turnBy(QUARTER);
    run();
    const { azimuth, elevation, scale } = viewpoint.look();
    expect(azimuth).toBeCloseTo(VIEW_ANGLES['3d'].azimuth + 2 * QUARTER, 9);
    expect(scale).toBeCloseTo(frameTurned(box, { azimuth, elevation }, picture).scale, 9);
  });

  test('from above, a button also comes back down: the sides must be seen', () => {
    const { viewpoint, run } = start();
    viewpoint.setView('top');
    run();
    viewpoint.turnBy(QUARTER);
    run();
    expect(viewpoint.look().elevation).toBeLessThan(1.3);
  });

  test('let go in full swing, the box glides a little and stops', () => {
    const { viewpoint, run } = start();
    viewpoint.turn(0.1, 0);
    viewpoint.release(3);
    const before = viewpoint.look().azimuth;
    const seconds = run();
    expect(seconds).toBeGreaterThan(0.5);
    expect(seconds).toBeLessThan(1.5);
    expect(viewpoint.look().azimuth - before).toBeGreaterThan(0.4);
    expect(viewpoint.look().azimuth - before).toBeLessThan(0.7);
  });

  test('without gliding for who wants less motion', () => {
    const { viewpoint } = start(true);
    viewpoint.turn(0.1, 0);
    viewpoint.release(3);
    expect(viewpoint.advance(1 / 60)).toBe(false);
  });

  test('a hand on the box stops the glide, but not a view on its way', () => {
    const { viewpoint, run } = start();
    viewpoint.release(3);
    viewpoint.advance(0.1);
    viewpoint.hold();
    expect(viewpoint.advance(0.1)).toBe(false);
    viewpoint.setView('top');
    viewpoint.advance(0.1);
    viewpoint.hold();
    run();
    expect(viewpoint.look()).toMatchObject(VIEW_ANGLES.top);
  });

  test('started from above, the frame joins the hand while it moves', () => {
    const { viewpoint, run } = start();
    viewpoint.setView('top');
    run();
    for (let frame = 0; frame < 32; frame++) {
      viewpoint.turn(0.02, -0.02);
      viewpoint.advance(1 / 60);
    }
    const { azimuth, elevation, scale, x, y } = viewpoint.look();
    const goal = frameTurned(box, { azimuth, elevation }, picture);
    expect(scale).toBeCloseTo(goal.scale, 9);
    expect(x).toBeCloseTo(goal.x, 9);
    expect(y).toBeCloseTo(goal.y, 9);
  });

  test('a view on its way gives way to the hand', () => {
    const { viewpoint } = start();
    viewpoint.setView('front');
    viewpoint.advance(0.2);
    const { azimuth } = viewpoint.look();
    viewpoint.turn(0.3, 0);
    viewpoint.advance(1 / 60);
    expect(viewpoint.look().azimuth).toBeCloseTo(azimuth + 0.3, 9);
  });
});

describe('zooming', () => {
  test('keeps what is under the pointer in its place', () => {
    const { viewpoint, under } = start();
    const before = under(400, 350);
    viewpoint.zoomBy(2.5, 400, 350);
    viewpoint.advance(1 / 60);
    under(400, 350).forEach((v, i) => expect(v).toBeCloseTo(before[i], 9));
  });

  test('from the whole box to six times larger, and back in the middle', () => {
    const { viewpoint } = start();
    const { x, y } = viewpoint.look();
    viewpoint.zoomBy(100, 10, 10);
    expect(viewpoint.look().zoom).toBe(6);
    viewpoint.zoomBy(0.001, 600, 600);
    expect(viewpoint.look()).toMatchObject({ zoom: 1, x, y });
  });

  test('the box cannot be pushed out of the picture', () => {
    const { viewpoint } = start();
    const { x, scale } = viewpoint.look();
    viewpoint.slide(5000, 0);
    expect(viewpoint.look().x).toBeCloseTo(x, 9);
    viewpoint.zoomBy(2);
    viewpoint.slide(5000, 0);
    expect((x - viewpoint.look().x) * scale).toBeCloseTo(picture.width / 4, 9);
  });
});

test('another box, or a window of another size: the angle chosen by hand stays', () => {
  const { viewpoint, run } = start();
  viewpoint.turnBy(QUARTER);
  run();
  const { azimuth } = viewpoint.look();
  viewpoint.load({ ...box, box: { length: 30, width: 20, height: 10 }, top: 20 });
  expect(viewpoint.look()).toMatchObject({ azimuth, zoom: 1 });
  viewpoint.resize();
  expect(viewpoint.look().azimuth).toBe(azimuth);
});
