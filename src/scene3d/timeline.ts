// The packing as one number. Everything that moves in the box is worked out from this progress, so any moment can be
// shown at once, forwards or backwards.
//
// n = the first n steps are packed. Between n and n + 1, the next step comes in from above, waits over its place,
// comes down, then the outline around it closes.
import { mix } from '../drawing/maths.ts';

const ARRIVED = 0.2;
const WAITING = 0.5;
const LANDED = 0.9;
const PHASES = [0, ARRIVED, WAITING, LANDED, 1];
const TINY = 1e-6;

/** Seconds spent coming in, waiting, coming down, and closing the outline. */
type Pace = readonly [number, number, number, number];
/** The wait is long enough to read a sentence of fifteen words. */
export const READING: Pace = [0.35, 2.15, 0.6, 0.3];
/** From one step to the next, with a button. */
export const BY_HAND: Pace = [0.3, 0.1, 0.5, 0.18];

export const secondsPerStep = (pace: Pace): number => pace.reduce((sum, seconds) => sum + seconds, 0);

/** What is seen at some progress. */
export interface Moment {
  /** Number of steps already in the box. The next one is on its way, unless everything is packed. */
  step: number;
  finished: boolean;
  /** Share of its waiting height at which the step is: 1 above the box, 0 in its place. */
  height: number;
  /** From 1 to 0 while it comes into the picture. */
  coming: number;
  landed: boolean;
  /** Thickness of the outline around the step, from 1 to 0 once it has landed. */
  outline: number;
}

export const momentOf = (progress: number, steps: number): Moment => {
  if (progress >= steps - TINY) return { step: steps, finished: true, height: 0, coming: 0, landed: true, outline: 0 };
  const step = Math.floor(progress + TINY);
  const at = Math.max(0, progress - step);
  const fallen = at < WAITING ? 0 : Math.min(1, (at - WAITING) / (LANDED - WAITING));
  return {
    step,
    finished: false,
    height: 1 - fallen ** 2,
    coming: at < ARRIVED ? (1 - at / ARRIVED) ** 3 : 0,
    landed: at >= LANDED,
    outline: at < LANDED ? 1 : 1 - (at - LANDED) / (1 - LANDED),
  };
};

/** Progress at which step n, from 1, waits above its place. One more than the number of steps gives the end. */
export const restOf = (n: number, steps: number): number => (n > steps ? steps : Math.max(0, n - 1) + WAITING);

/** Is a step waiting above its place? */
export const isResting = (progress: number): boolean => progress - Math.floor(progress) === WAITING;

/** How many steps have already been seen waiting above their place. */
export const stepsSeen = (progress: number): number => Math.floor(progress - WAITING + TINY) + 1;

/** Moves a progress by some seconds, each phase at its own pace, without going past `limit`. */
export const advance = (progress: number, seconds: number, limit: number, pace: Pace): number => {
  const forwards = limit > progress;
  let at = progress;
  let left = seconds;
  while (left > TINY && Math.abs(limit - at) > TINY) {
    const step = forwards ? Math.floor(at + TINY) : Math.ceil(at - TINY) - 1;
    const phase = forwards
      ? PHASES.filter((start) => at - step >= start - TINY).length - 1
      : PHASES.findIndex((end) => at - step <= end + TINY) - 1;
    const next = step + PHASES[forwards ? phase + 1 : phase];
    const stop = forwards ? Math.min(next, limit) : Math.max(next, limit);
    const speed = (PHASES[phase + 1] - PHASES[phase]) / pace[phase];
    const needed = Math.abs(stop - at) / speed;
    if (needed > left) return mix(at, stop, left / needed);
    at = stop;
    left -= needed;
  }
  return Math.abs(limit - at) <= TINY ? limit : at;
};
