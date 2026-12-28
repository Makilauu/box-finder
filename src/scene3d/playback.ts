// Going through the steps: at once, with one movement, or read from start to end. It only knows the progress; the
// scene draws what it stands for.
import { clamp } from '../drawing/maths.ts';
import { advance, BY_HAND, isResting, READING, restOf, secondsPerStep, stepsSeen } from './timeline.ts';

interface Listeners {
  /** Called each time the progress changes. */
  onProgress?: (progress: number) => void;
  /** Called when the reading has packed the last step. */
  onEnd?: () => void;
  /** Something has to move, or has changed: a picture is needed. */
  redraw: () => void;
}

export const createPlayback = ({ onProgress, onEnd, redraw }: Listeners) => {
  let steps = 0;
  let progress = 0;
  /** Where the movement under way ends. null: nothing moves. */
  let target: number | null = null;
  let playing = false;
  let speed = 1;
  let reduced = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stop = (): void => {
    target = null;
    playing = false;
    clearTimeout(timer);
  };
  const moveTo = (value: number): void => {
    progress = value;
    onProgress?.(progress);
  };
  const show = (value: number): void => {
    stop();
    moveTo(clamp(value, 0, steps));
    redraw();
  };
  const goTo = (value: number): void => {
    const wanted = clamp(value, 0, steps);
    if (reduced) {
      show(wanted);
      return;
    }
    stop();
    // A long way: straight to the start of the last move, without packing everything again.
    if (Math.abs(wanted - progress) > 1.6) progress = Math.max(0, Math.ceil(wanted) - 1);
    target = wanted;
    redraw();
  };

  /** Without movement, reading is one still picture per step. */
  const showNext = (): void => {
    const next = stepsSeen(progress) + 1;
    moveTo(restOf(next, steps));
    redraw();
    if (next <= steps) timer = setTimeout(showNext, (secondsPerStep(READING) * 1000) / speed);
    else {
      stop();
      onEnd?.();
    }
  };

  return {
    progress: (): number => progress,
    /** Reading, not just on its way to a step. */
    isPlaying: (): boolean => playing,
    /** Another box, empty. */
    load: (count: number): void => {
      stop();
      steps = count;
      progress = 0;
    },
    /** Goes there at once. */
    show,
    /** Goes there with one movement. Can be called again while it is moving. */
    goTo,
    /** Reads from where it is to the end; starts again when everything is packed. */
    play: (atSpeed = speed): void => {
      stop();
      speed = atSpeed;
      if (progress >= steps) progress = 0;
      playing = true;
      if (!reduced) {
        target = steps;
        redraw();
      } else if (isResting(progress)) timer = setTimeout(showNext, 1200 / speed); // this step has been seen already
      else showNext();
    },
    pause: (): void => {
      stop();
      onProgress?.(progress);
    },
    /** Without telling anyone: the scene is going away. */
    stop,
    setSpeed: (value: number): void => {
      speed = value;
    },
    setReducedMotion: (on: boolean): void => {
      reduced = on;
    },
    /** Moves on by some seconds. Returns whether there is still something to move. */
    advance: (seconds: number): boolean => {
      if (target === null) return false;
      const next = advance(progress, seconds * (playing ? speed : 1), target, playing ? READING : BY_HAND);
      const ended = next === target && playing;
      if (next === target) stop();
      moveTo(next);
      if (ended) onEnd?.();
      return target !== null;
    },
  };
};
