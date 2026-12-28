import type { Size } from '../domain/types.ts';
import { besideBox } from './besideBox.ts';
import { drawBoxAt } from './boxDrawing.ts';
import { Shapes } from './BoxDrawing.tsx';
import { faces } from './iso.ts';
import { INK } from './patterns.ts';
import { skinOf } from './skins.ts';

interface Props {
  box: Size;
  /** Sized the way it is shown: length along the box. */
  piece: Size;
  /** Position in the order: its pattern. */
  product: number;
  /** The side that does not go in and the room there is, along the length or upwards. */
  side: string;
  room: string;
  along: 'length' | 'height';
  label: string;
  className?: string;
}

const WIDTH = 580;
const HEIGHT = 600;
const GROUND = '0.866 0.5 -0.866 0.5';

/** The product that does not go in, next to the box that comes closest, with the two sizes to compare. */
export const BesideBox = ({ box, piece: shown, product, side, room, along, label, className }: Props) => {
  const { project, piece } = besideBox(box, shown, along, WIDTH, HEIGHT);
  const face = faces(project, piece);
  const { faces: fills, edge } = skinOf(product);
  const [boxX, boxY] = along === 'length' ? project(box.length / 2, box.width, 0) : project(box.length, 0, box.height / 2);
  const [pieceX, pieceY] = along === 'length' ? project(piece.x + piece.length / 2, piece.y + piece.width, 0) : project(piece.x, piece.y + piece.width, piece.height / 2);
  return (
    <svg className={className} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <Shapes shapes={drawBoxAt(box, [], project, {})} />
      <polygon points={face.outline} fill="#fff" stroke="#fff" strokeWidth="16" />
      <polygon points={face.outline} fill="#fff" strokeWidth="8" />
      <g stroke={edge} strokeWidth="2">
        <polygon points={face.top} fill={fills[0]} />
        <polygon points={face.left} fill={fills[1]} />
        <polygon points={face.right} fill={fills[2]} />
      </g>
      <g fill={INK} stroke="none" fontSize="34" fontWeight="800" style={{ fontStretch: '75%' }}>
        {along === 'length' ? (
          <>
            <text transform={`matrix(${GROUND} ${(boxX - 26).toFixed(1)} ${(boxY + 19).toFixed(1)})`} textAnchor="middle">{room}</text>
            <text transform={`matrix(${GROUND} ${(pieceX - 30).toFixed(1)} ${(pieceY + 22).toFixed(1)})`} textAnchor="middle">{side}</text>
          </>
        ) : (
          <>
            <text x={boxX + 10} y={boxY + 12}>{room}</text>
            <text x={pieceX - 14} y={pieceY + 12} textAnchor="end">{side}</text>
          </>
        )}
      </g>
    </svg>
  );
};
