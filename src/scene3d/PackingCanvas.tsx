import { useEffect, useRef } from 'react';
import type { PackingScene, SceneContent, SceneOptions } from './packingScene.ts';
import styles from './PackingCanvas.module.css';

interface Props extends Pick<SceneOptions, 'frontLabel' | 'backLabel' | 'margins' | 'onProgress' | 'onEnd' | 'onView'> {
  /** Keep the same object between two drawings (useMemo): a new one empties the box and starts again. */
  content: SceneContent;
  /** Where to start, from 0 (empty) to the number of steps (full). Read when the content changes. */
  start: number;
  /** What the picture shows, in words. */
  label: string;
  /** Gives the scene once it is ready, and null when it goes. */
  onScene: (scene: PackingScene | null) => void;
  /** This device has no 3D. */
  onUnavailable: () => void;
}

/** Asked before Three.js is downloaded: where there is no 3D, it would weigh for nothing. */
const has3D = (): boolean => {
  const context = document.createElement('canvas').getContext('webgl2');
  // A browser keeps few contexts alive: this one is given back at once.
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
};

/** The 3D scene in the page. Three.js is loaded here, and only when a box is shown. */
export const PackingCanvas = (props: Props) => {
  const frame = useRef<HTMLDivElement>(null);
  const scene = useRef<PackingScene | null>(null);
  // The scene outlives the drawings of React: it always calls the functions of the last one.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const { content, label, frontLabel, backLabel } = props;

  useEffect(() => {
    if (!has3D()) {
      latest.current.onUnavailable();
      return;
    }
    let gone = false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const follow = () => scene.current?.setReducedMotion(reduced.matches);
    void import('./packingScene.ts')
      .then(({ createPackingScene }) => {
        if (gone || !frame.current) return;
        const now = latest.current;
        const created = createPackingScene(frame.current, {
          frontLabel: now.frontLabel,
          backLabel: now.backLabel,
          fontFamily: 'Archivo Variable, Archivo, Arial, sans-serif',
          reducedMotion: reduced?.matches,
          margins: (view) => latest.current.margins?.(view) ?? {},
          onProgress: (progress) => latest.current.onProgress?.(progress),
          onEnd: () => latest.current.onEnd?.(),
          onView: (view) => latest.current.onView?.(view),
        });
        scene.current = created;
        created.load(now.content);
        created.show(now.start);
        reduced?.addEventListener('change', follow);
        latest.current.onScene(created);
      })
      .catch(() => {
        if (!gone) latest.current.onUnavailable();
      });
    return () => {
      gone = true;
      reduced?.removeEventListener('change', follow);
      if (!scene.current) return;
      scene.current.dispose();
      scene.current = null;
      latest.current.onScene(null);
    };
  }, []);

  const shown = useRef(content);
  useEffect(() => {
    if (shown.current === content) return;
    shown.current = content;
    scene.current?.load(content);
    scene.current?.show(latest.current.start);
  }, [content]);

  useEffect(() => { scene.current?.setLabels(frontLabel, backLabel); }, [frontLabel, backLabel]);

  return <div ref={frame} className={styles.frame} role="img" aria-label={label} />;
};
