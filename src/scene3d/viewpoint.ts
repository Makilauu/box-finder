// The camera in motion: the three views, turning, zooming and sliding. It knows nothing of the mouse, nor of the
// drawing: it says from where to look at the box, and moves on when time passes.
import { clamp, mix, smooth } from '../drawing/maths.ts';
import { type Angle, type Framing, frameTurned, frameView, type Picture, type SceneView, type Subject, VIEW_ANGLES } from './camera.ts';

const CLOSEST = 6; // times larger than the whole box in the picture

/** Where the camera is and what it shows, zoom included. */
export interface Look extends Angle, Framing {
  zoom: number;
}

interface Options {
  /** Read again at each move: its size can change. */
  picture: Picture;
  /** 'free' as soon as the box is turned by hand. */
  onView?: (view: SceneView | 'free') => void;
}

/** A movement under way. What it leaves out follows the hand. */
interface Flight {
  seconds: number;
  /** From 0 to 1. */
  share: number;
  from: Look & { panX: number; panY: number };
  angle: Angle | null;
  /** Ends on the whole box, without zoom. */
  whole: boolean;
}

export const createViewpoint = ({ picture, onView }: Options) => {
  let subject: Subject = { box: { length: 1, width: 1, height: 1 }, top: 1, words: { front: 0, back: 0 } };
  let view: SceneView | 'free' = '3d';
  let angle = VIEW_ANGLES['3d'];
  /** The whole box in the picture. Zoom and pan come on top of it. */
  let framing: Framing = { scale: 1, x: 0, y: 0 };
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let flight: Flight | null = null;
  /** Radians per second. */
  let spin = 0;
  let reduced = false;

  /** How the whole box should be framed, for the view or the angle of this very moment. */
  const wanted = (): Framing => (view === 'free' ? frameTurned(subject, angle, picture) : frameView(subject, view, picture));

  const keepInside = (): void => {
    const room = 1 - 1 / zoom;
    const [mostX, mostY] = [picture.width, picture.height].map((size) => (size / 2 / framing.scale) * room);
    panX = clamp(panX, -mostX, mostX);
    panY = clamp(panY, -mostY, mostY);
  };

  const fly = (to: { angle?: Angle; whole?: boolean; seconds: number }): void => {
    flight = {
      seconds: reduced ? 1e-4 : to.seconds,
      share: 0,
      from: { ...angle, ...framing, zoom, panX, panY },
      angle: to.angle ?? null,
      whole: to.whole ?? false,
    };
  };

  const placeAt = ({ from, angle: to, whole, share }: Flight): void => {
    const done = smooth(0, 1, share);
    if (to) angle = { azimuth: mix(from.azimuth, to.azimuth, done), elevation: mix(from.elevation, to.elevation, done) };
    if (whole) {
      zoom = mix(from.zoom, 1, done);
      panX = mix(from.panX, 0, done);
      panY = mix(from.panY, 0, done);
    }
    const goal = wanted();
    framing = { scale: mix(from.scale, goal.scale, done), x: mix(from.x, goal.x, done), y: mix(from.y, goal.y, done) };
  };

  /** Ends the movement under way at once. */
  const arrive = (): void => {
    if (flight) placeAt({ ...flight, share: 1 });
    flight = null;
    framing = wanted();
    keepInside();
  };

  /** From now on the hand decides the angle. From another view, the frame joins it with a smooth move. */
  const free = (): void => {
    const away = flight ? flight.angle !== null : view === 'top' || view === 'front';
    if (view !== 'free') {
      view = 'free';
      onView?.(view);
    }
    if (away) fly({ seconds: 0.5 });
  };

  const setView = (next: SceneView): void => {
    view = next;
    spin = 0;
    const { azimuth, elevation } = VIEW_ANGLES[next];
    const shortest = Math.atan2(Math.sin(azimuth - angle.azimuth), Math.cos(azimuth - angle.azimuth));
    fly({ angle: { azimuth: angle.azimuth + shortest, elevation }, whole: true, seconds: 0.5 });
    onView?.(next);
  };

  return {
    look: (): Look => ({ ...angle, scale: framing.scale * zoom, x: framing.x + panX, y: framing.y + panY, zoom }),

    /** Another box to look at, from the same angle. */
    load: (next: Subject): void => {
      subject = next;
      flight = null;
      spin = 0;
      zoom = 1;
      panX = 0;
      panY = 0;
      if (view !== 'free') angle = VIEW_ANGLES[view];
      framing = wanted();
    },
    resize: arrive,

    setView,
    /** The whole box again, straight. */
    reset: (): void => setView(view === 'free' ? '3d' : view),

    /** Follows the hand, in radians. */
    turn: (azimuth: number, elevation: number): void => {
      free();
      angle = { azimuth: angle.azimuth + azimuth, elevation: clamp(angle.elevation + elevation, 0, Math.PI / 2) };
    },
    /** Turns in one smooth move. Clicks add up. */
    turnBy: (azimuth: number): void => {
      const { azimuth: from, elevation } = flight?.angle ?? angle;
      free();
      // Neither from above nor from the ground: the sides that come round must be seen.
      fly({ angle: { azimuth: from + azimuth, elevation: clamp(elevation, 0.35, 1.2) }, seconds: 0.4 });
    },
    /** A hand is on the box: it stops gliding. */
    hold: (): void => {
      spin = 0;
    },
    /** The hand lets go at some speed, in radians per second: the box glides on. */
    release: (speed: number): void => {
      spin = reduced ? 0 : clamp(speed, -6, 6);
    },

    /** Around a point of the picture, in pixels: what is there does not move. */
    zoomBy: (factor: number, x = picture.width / 2, y = picture.height / 2): void => {
      const before = zoom;
      zoom = clamp(zoom * factor, 1, CLOSEST);
      const moved = (1 / before - 1 / zoom) / framing.scale;
      panX += (x - picture.width / 2) * moved;
      panY -= (y - picture.height / 2) * moved;
      keepInside();
    },
    /** Moves the picture with the hand, in pixels. */
    slide: (x: number, y: number): void => {
      panX -= x / (framing.scale * zoom);
      panY += y / (framing.scale * zoom);
      keepInside();
    },

    setReducedMotion: (on: boolean): void => {
      reduced = on;
    },
    /** Moves on by some seconds. Returns whether there is still something to move. */
    advance: (seconds: number): boolean => {
      if (Math.abs(spin) > 0.02) {
        angle = { ...angle, azimuth: angle.azimuth + spin * seconds };
        spin *= Math.exp(-5 * seconds);
      } else spin = 0;
      if (!flight) framing = wanted();
      else {
        flight.share = Math.min(1, flight.share + seconds / flight.seconds);
        placeAt(flight);
        if (flight.share >= 1) flight = null;
      }
      return flight !== null || spin !== 0;
    },
  };
};

export type Viewpoint = ReturnType<typeof createViewpoint>;
