import { texts, useTexts } from '../i18n/language.tsx';
import type { PackingScene } from './packingScene.ts';
import styles from './TurnButtons.module.css';

const words = texts(
  { turn: 'Turn the box', left: 'Turn to the left', right: 'Turn to the right', zoom: 'Zoom', out: 'Zoom out', in: 'Zoom in' },
  { turn: 'Tourner la boîte', left: 'Tourner vers la gauche', right: 'Tourner vers la droite', zoom: 'Zoom', out: 'Dézoomer', in: 'Zoomer' },
);

const EIGHTH = Math.PI / 4; // of a turn

/**
 * For those who cannot or do not think of dragging the picture. The arrows show the turn as seen from above: to the
 * left, the side one looks at goes left, which is clockwise.
 */
export const TurnButtons = ({ scene, className }: { scene: PackingScene; className?: string }) => {
  const t = useTexts(words);
  return (
    <div className={[styles.buttons, className].filter(Boolean).join(' ')}>
      <div className={styles.pair} role="group" aria-label={t.turn}>
        <button type="button" aria-label={t.left} onClick={() => scene.turnBy(EIGHTH)}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3"><path d="M17 9a7 7 0 1 0 0 5" /><path d="M18 3v6h-6" /></svg>
        </button>
        <button type="button" aria-label={t.right} onClick={() => scene.turnBy(-EIGHTH)}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 9a7 7 0 1 1 0 5" /><path d="M4 3v6h6" /></svg>
        </button>
      </div>
      <div className={styles.pair} role="group" aria-label={t.zoom}>
        <button type="button" aria-label={t.out} onClick={() => scene.zoomBy(0.7)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="3.4"><path d="M3 10h14" /></svg>
        </button>
        <button type="button" aria-label={t.in} onClick={() => scene.zoomBy(1.43)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="3.4"><path d="M3 10h14M10 3v14" /></svg>
        </button>
      </div>
    </div>
  );
};
