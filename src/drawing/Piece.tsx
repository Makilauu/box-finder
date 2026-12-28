import type { CSSProperties } from 'react';
import type { Size } from '../domain/types.ts';
import { faces, isometric } from './iso.ts';
import { INK } from './patterns.ts';
import { skinOf } from './skins.ts';

const FRAME = 60;

/** Scale at which the largest of these products fills the little frame. */
export const pieceScale = (products: readonly Size[]): number =>
  Math.min(...products.map(({ length: L, width: W, height: H }) => Math.min((FRAME - 4) / ((L + W) * 0.866), (FRAME - 4) / ((L + W) / 2 + H))));

interface Props {
  size: Size;
  product: number;
  scale: number;
  /** With the number of the product on top, as in the drawings of the box. */
  numbered?: boolean;
}

/** One product alone, as it was measured. Decoration: its name is next to it. */
export const Piece = ({ size, product, scale, numbered }: Props) => {
  const { length: L, width: W, height: H } = size;
  const smallest = 24 / Math.max(L, W, H); // even a screw next to a tube must show, and its pattern with it
  const s = Math.max(scale, smallest);
  const width = Math.ceil((L + W) * 0.866 * s) + 4;
  const height = Math.ceil(((L + W) / 2 + H) * s) + 4;
  const project = isometric(s, W * 0.866 * s + 2, H * s + 2);
  const face = faces(project, { x: 0, y: 0, z: 0, ...size });
  const [x, y] = project(L / 2, W / 2, H);
  const { faces: fills, edge } = skinOf(product);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" stroke={edge} strokeWidth="1.8" strokeLinejoin="round" style={{ flex: 'none', '--width': `${width}px` } as CSSProperties}>
      <polygon points={face.top} fill={fills[0]} />
      <polygon points={face.left} fill={fills[1]} />
      <polygon points={face.right} fill={fills[2]} />
      {numbered && (
        <>
          <circle cx={x} cy={Math.max(y, 9)} r="8" fill="#fff" stroke={INK} strokeWidth="1.4" />
          <text x={x} y={Math.max(y, 9) + 3.6} fontSize="10" fontWeight="800" textAnchor="middle" fill={INK} stroke="none">{product + 1}</text>
        </>
      )}
    </svg>
  );
};
