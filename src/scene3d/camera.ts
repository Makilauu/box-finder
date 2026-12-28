// Where the box is seen from, and how large it is drawn. Pure geometry, without Three.js.
import type { Eye } from '../drawing/badges.ts';
import { clamp, dot, mix, smooth, type Triple } from '../drawing/maths.ts';
import { flapsOf, flapsShown, type GroundWord, groundWords } from './boxShape.ts';
import type { SceneBox } from './content.ts';

export type SceneView = '3d' | 'top' | 'front';

/** In radians. Azimuth 0 looks at the front of the box, elevation 90° looks from above. */
export interface Angle {
  azimuth: number;
  elevation: number;
}

/** '3d' is the angle of the flat drawings: the three sides are equally visible. */
export const VIEW_ANGLES: Record<SceneView, Angle> = {
  '3d': { azimuth: Math.PI / 4, elevation: Math.atan(Math.SQRT1_2) },
  top: { azimuth: 0, elevation: Math.PI / 2 },
  front: { azimuth: 0, elevation: 0 },
};

/** Right and up on the screen, and the direction of the viewer, in the axes of the scene. */
export const axesOf = ({ azimuth, elevation }: Angle): { right: Triple; up: Triple; toCamera: Triple } => {
  const [sinA, cosA] = [Math.sin(azimuth), Math.cos(azimuth)];
  const [sinE, cosE] = [Math.sin(elevation), Math.cos(elevation)];
  return {
    right: [cosA, 0, -sinA],
    up: [-sinA * sinE, cosE, -cosA * sinE],
    toCamera: [sinA * cosE, sinE, cosA * cosE],
  };
};

/** What must be entirely visible. */
export interface Subject {
  box: SceneBox;
  /** Height of the highest thing shown: the items that wait above the box. */
  top: number;
  /** Length of the words on the ground, compared with their height. 0: no word on this side. */
  words: { front: number; back: number };
}

export interface Margins {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/** The picture, in pixels. */
export interface Picture {
  width: number;
  height: number;
  /** For the buttons laid over it, and 'free' for all the room they take: when the box is turned by hand. */
  margins: (view: SceneView | 'free') => Margins;
}

/** How large the box is drawn, and what is in the middle of the picture: a distance from the middle of the box. */
export interface Framing {
  /** Pixels per unit. */
  scale: number;
  x: number;
  y: number;
}

const middleOf = ({ length, width, height }: SceneBox): Triple => [length / 2, height / 2, width / 2];

export const eyeOf = (angle: Angle, { scale, x, y }: Framing, box: SceneBox, { width, height }: Picture): Eye => {
  const axes = axesOf(angle);
  const middle = middleOf(box);
  return { ...axes, scale, x: dot(middle, axes.right) + x, y: dot(middle, axes.up) + y, width, height };
};

const cornersOf = ({ length, width }: SceneBox, bottom: number, top: number): Triple[] =>
  [0, length].flatMap((x) => [bottom, top].flatMap((y) => [0, width].map((z): Triple => [x, y, z])));

/** The points that stick out the most, seen from this angle. `all`: with the flaps and the word that are hidden. */
export const pointsToShow = ({ box, top, words }: Subject, angle: Angle, all = false): Triple[] => {
  const { toCamera } = axesOf(angle);
  const points = cornersOf(box, 0, top);
  const flaps = flapsShown(toCamera);
  flapsOf(box).forEach(({ tips }, i) => {
    if (all || flaps[i] > 0) points.push(...tips);
  });
  const { front, back } = groundWords(box, toCamera);
  // Flat on the ground, a word cannot be read from the front.
  const readable = toCamera[1] > 0.02;
  const addWord = ({ center, size, shown }: GroundWord, length: number, side: 1 | -1): void => {
    if (length === 0 || !(all || (readable && shown > 0))) return;
    const far = center[2] + (side * size) / 2;
    points.push([center[0] - (size * length) / 2, 0, far], [center[0] + (size * length) / 2, 0, far]);
  };
  addWord(front, words.front, 1);
  addWord(back, words.back, -1);
  return points;
};

type Sides = Record<'left' | 'right' | 'bottom' | 'top', number>;

/** Sides of the smallest frame around these points on the screen, at scale 1, from the middle of the box. */
const edgesOf = ({ box }: Subject, angle: Angle, points: readonly Triple[]): Sides => {
  const { right, up } = axesOf(angle);
  const middle = middleOf(box);
  const across = points.map((point) => dot(point, right) - dot(middle, right));
  const upwards = points.map((point) => dot(point, up) - dot(middle, up));
  return { left: Math.min(...across), right: Math.max(...across), bottom: Math.min(...upwards), top: Math.max(...upwards) };
};

/** Room on each side of the middle of the picture, in pixels. */
const roomIn = ({ width, height, margins }: Picture, view: SceneView | 'free'): Sides => {
  const { top = 0, right = 0, bottom = 0, left = 0 } = margins(view);
  const edge = Math.min(14, width * 0.03);
  return { left: width / 2 - left - edge, right: width / 2 - right - edge, bottom: height / 2 - bottom - edge, top: height / 2 - top - edge };
};

const mixSides = (a: Sides, b: Sides, share: number): Sides => ({
  left: mix(a.left, b.left, share),
  right: mix(a.right, b.right, share),
  bottom: mix(a.bottom, b.bottom, share),
  top: mix(a.top, b.top, share),
});

/** Something to show, and the room it has to stay in. */
interface Part {
  seen: Sides;
  room: Sides;
}

/** The flaps may reach above the buttons. The box itself never goes under them. */
const boxItself = (subject: Subject, angle: Angle, picture: Picture): Part =>
  ({ seen: edgesOf(subject, angle, cornersOf(subject.box, 0, subject.box.height)), room: roomIn(picture, 'free') });

/** The largest scale at which every part has its room. */
const largestScale = (parts: readonly Part[]): number =>
  Math.max(1e-6, Math.min(...parts.flatMap((a) => parts.flatMap((b) => [
    (a.room.right + b.room.left) / (a.seen.right - b.seen.left),
    (a.room.top + b.room.bottom) / (a.seen.top - b.seen.bottom),
  ]))));

/** At some scale, from where to where the middle of the picture can go without cutting anything. */
const rangeOf = (parts: readonly Part[], scale: number) => ({
  left: Math.max(...parts.map(({ seen, room }) => seen.right - room.right / scale)),
  right: Math.min(...parts.map(({ seen, room }) => seen.left + room.left / scale)),
  bottom: Math.max(...parts.map(({ seen, room }) => seen.top - room.top / scale)),
  top: Math.min(...parts.map(({ seen, room }) => seen.bottom + room.bottom / scale)),
});

/** One of the three views: as large as possible, and in the middle of its room unless the box needs to move aside. */
export const frameView = (subject: Subject, view: SceneView, picture: Picture): Framing => {
  const angle = VIEW_ANGLES[view];
  const whole = { seen: edgesOf(subject, angle, pointsToShow(subject, angle)), room: roomIn(picture, view) };
  const parts = [whole, boxItself(subject, angle, picture)];
  const scale = largestScale(parts);
  const wanted = rangeOf([whole], scale);
  const { left, right, bottom, top } = rangeOf(parts, scale);
  return { scale, x: clamp((wanted.left + wanted.right) / 2, left, right), y: clamp((wanted.bottom + wanted.top) / 2, bottom, top) };
};

/** Beyond this distance from the '3d' angle, the box may point anywhere: it leaves the buttons all their room. */
const FAR = Math.PI / 6;

/**
 * Turned by hand, the box keeps its size and its place, like an object held in front of you. It only moves back or
 * aside as much as it takes for nothing to be cut.
 */
export const frameTurned = (subject: Subject, angle: Angle, picture: Picture): Framing => {
  const start = VIEW_ANGLES['3d'];
  const turned = Math.atan2(Math.sin(angle.azimuth - start.azimuth), Math.cos(angle.azimuth - start.azimuth));
  const far = smooth(0, FAR, Math.hypot(turned, angle.elevation - start.elevation));
  // Far from the start, room is kept for every flap and both words: the box does not jump when one of them appears.
  const seen = mixSides(
    edgesOf(subject, angle, pointsToShow(subject, angle)),
    edgesOf(subject, angle, pointsToShow(subject, angle, true)),
    far,
  );
  const room = mixSides(roomIn(picture, '3d'), roomIn(picture, 'free'), far);
  const parts = [{ seen, room }, boxItself(subject, angle, picture)];
  const rest = frameView(subject, '3d', picture);
  const scale = Math.min(rest.scale, largestScale(parts));
  const { left, right, bottom, top } = rangeOf(parts, scale);
  return { scale, x: clamp(rest.x, left, right), y: clamp(rest.y, bottom, top) };
};
