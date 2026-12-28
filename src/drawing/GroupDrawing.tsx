import { useMemo } from 'react';
import type { Size } from '../domain/types.ts';
import { Shapes } from './BoxDrawing.tsx';
import styles from './GroupDrawing.module.css';
import { type Contents, drawGroup, type GroupFrame } from './groupDrawing.ts';

interface Props extends GroupFrame {
  size: Size;
  contents: Contents;
  /** What it does not show. */
  note?: string;
  className?: string;
}

/** The boxes of one choice side by side. Decoration: the text next to it says the same, and `note` what is missing. */
export const GroupDrawing = ({ size, contents, note, className, ...frame }: Props) => {
  const { width, height, caption, maxScale, line } = frame;
  const shapes = useMemo(
    () => drawGroup(size, contents, { width, height, caption, maxScale, line }),
    [size, contents, width, height, caption, maxScale, line],
  );
  return (
    <div className={className}>
      <svg className={styles.drawing} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
        <Shapes shapes={shapes} />
      </svg>
      {note && <p className={styles.note}>{note}</p>}
    </div>
  );
};
