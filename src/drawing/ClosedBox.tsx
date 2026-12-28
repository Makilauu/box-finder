import type { Size } from '../domain/types.ts';
import { faces, isometric, points } from './iso.ts';
import { INK } from './patterns.ts';

interface Props {
  size: Size;
  /** Pixels per unit: the same for a whole list, so that one sees which box is larger. */
  scale: number;
}

const WIDTH = 72;
const HEIGHT = 60;

/** Scale at which the largest box of a list fills its frame. */
export const closedScale = (sizes: readonly Size[]): number =>
  Math.min(...sizes.map(({ length, width: w, height: h }) => Math.min((WIDTH - 4) / ((length + w) * 0.866), (HEIGHT - 4) / ((length + w) / 2 + h))));

/** A closed box with its strip of tape, for lists. Decoration. */
export const ClosedBox = ({ size, scale }: Props) => {
  const { length: L, width: W, height: H } = size;
  const project = isometric(scale, WIDTH / 2 - ((L - W) * 0.866 * scale) / 2, HEIGHT / 2 - ((L + W) / 2 - H) * scale / 2);
  const face = faces(project, { x: 0, y: 0, z: 0, ...size });
  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" style={{ flex: 'none' }}>
      <polygon points={face.top} fill="#e3c79f" />
      <polygon points={face.left} fill="#cda577" />
      <polygon points={face.right} fill="#b08350" />
      <polyline points={points(project, [[0, W / 2, H], [L, W / 2, H], [L, W / 2, H * 0.7]])} fill="none" strokeWidth="2.6" />
    </svg>
  );
};
