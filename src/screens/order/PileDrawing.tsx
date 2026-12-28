import { memo, useMemo } from 'react';
import type { ReadyProduct } from '../../domain/order.ts';
import { Shapes } from '../../drawing/BoxDrawing.tsx';
import { faces, points } from '../../drawing/iso.ts';
import { INK } from '../../drawing/patterns.ts';
import { drawPile, type Frame, pile, type PileProduct } from '../../drawing/pile.ts';
import { useWide } from '../../ui/useMedia.ts';
import styles from './PileDrawing.module.css';

interface Props {
  products: readonly ReadyProduct[];
  /** What the drawing shows, in words. */
  label: string;
  className?: string;
}

/** Two sizes of paper: the patterns keep the same grain on a phone instead of shrinking with the drawing. */
const WIDE: Frame = { width: 576, height: 492 };
const PHONE: Frame = { width: 390, height: 216 };

/** The products of the order, lying around before they are packed. */
export const PileDrawing = memo(({ products, label, className }: Props) => {
  const frame = useWide() ? WIDE : PHONE;
  // As a text: typing a name changes nothing to the drawing.
  const key = JSON.stringify(products.map(({ position, length, width, height, quantity }): PileProduct => ({ position, length, width, height, quantity })));
  const drawing = useMemo(() => <Shapes shapes={drawPile(JSON.parse(key) as PileProduct[], frame)} />, [key, frame]);
  const empty = products.length === 0;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      role={empty ? undefined : 'img'}
      aria-label={empty ? undefined : label}
      aria-hidden={empty || undefined}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {empty ? <FreePlace frame={frame} /> : drawing}
    </svg>
  );
});

/** Nothing to draw yet: the outline of the first product to come. */
const FreePlace = ({ frame }: { frame: Frame }) => {
  const { pieces: [piece], project } = pile([{ position: 0, quantity: 1, length: 30, width: 20, height: 20 }], frame);
  const { x, y, length, width, height } = piece;
  const [X, Y] = [x + length, y + width];
  return (
    <g className={styles.free} fill="none" stroke={INK}>
      <polygon points={faces(project, piece).outline} />
      <polyline points={points(project, [[x, Y, height], [X, Y, height], [X, y, height]])} />
      <polyline points={points(project, [[X, Y, height], [X, Y, 0]])} />
    </g>
  );
};
