import { useCallback, useEffect, useState } from 'react';
import type { PackingScene } from '../../scene3d/packingScene.ts';

/** Speeds one can choose, the usual one first. */
const SPEEDS = [1, 2, 0.5] as const;

export interface Player {
  /** From 1 to `total`: the step waiting to go in. `total` + 1: everything is in. */
  step: number;
  playing: boolean;
  speed: number;
  goTo: (step: number) => void;
  play: () => void;
  pause: () => void;
  changeSpeed: () => void;
  /** To be called by the scene. */
  followProgress: (progress: number) => void;
  ended: () => void;
}

const stepAt = (progress: number, total: number): number => (progress >= total - 1e-6 ? total + 1 : Math.floor(progress + 1e-7) + 1);

/** Where one is in the packing of a box. The scene moves; without a scene, the steps simply follow each other. */
export const usePlayer = (scene: PackingScene | null, total: number, boxKey: string): Player => {
  const start = { boxKey, step: 1, playing: false };
  const [state, setState] = useState(start);
  const [speed, setSpeed] = useState<number>(SPEEDS[0]);
  // Another box: back to its first step, like the scene, even when one has already been there.
  if (state.boxKey !== boxKey) setState(start);
  const { step, playing } = state.boxKey === boxKey ? state : start;
  const change = useCallback((changes: Partial<Omit<typeof state, 'boxKey'>>) =>
    setState((now) => (now.boxKey === boxKey ? { ...now, ...changes } : now)), [boxKey]);

  const pause = useCallback(() => {
    scene?.pause();
    change({ playing: false });
  }, [scene, change]);
  const goTo = useCallback((next: number) => {
    const wanted = Math.min(total + 1, Math.max(1, next));
    if (scene) {
      scene.pause();
      scene.goTo(scene.restOf(wanted));
    }
    change({ step: wanted, playing: false });
  }, [scene, total, change]);

  // Leaving the box stops the reading.
  useEffect(() => () => scene?.pause(), [scene, boxKey]);

  return {
    step,
    playing,
    speed,
    goTo,
    pause,
    play: () => {
      if (!scene) return;
      scene.play(speed);
      change({ playing: true });
    },
    changeSpeed: () => {
      const next = SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
      setSpeed(next);
      scene?.setSpeed(next);
    },
    followProgress: (progress) => {
      // While a button is taking us somewhere, the words already say where: only the reading moves them.
      if (scene?.isPlaying()) change({ step: stepAt(progress, total) });
    },
    ended: () => change({ step: total + 1, playing: false }),
  };
};
