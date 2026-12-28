import type { Size } from '../domain/types.ts';
import { drawBoxAt } from './boxDrawing.ts';
import { Shapes } from './BoxDrawing.tsx';
import { fitBox } from './iso.ts';
import { INK } from './patterns.ts';

interface Props {
  size: Size;
  /** What to write along the length, the width and the height. */
  sides: readonly [string, string, string];
  label: string;
  className?: string;
}

const WIDTH = 540;
const HEIGHT = 430;
const ROOM = 44; // for the figures, around the drawing

/** An empty open box with its three sizes written along its edges. */
export const SizedBox = ({ size, sides, label, className }: Props) => {
  const { project } = fitBox(size, WIDTH - 2 * ROOM, HEIGHT - ROOM);
  const { length: L, width: W, height: H } = size;
  const at = (x: number, y: number, z: number, lean: string, dx: number, dy: number) => {
    const [px, py] = project(x, y, z);
    return `matrix(${lean} ${(px + dx).toFixed(1)} ${(py + dy).toFixed(1)})`;
  };
  return (
    <svg className={className} viewBox={`${-ROOM} 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <Shapes shapes={drawBoxAt(size, [], project, {})} />
      <g fill={INK} stroke="none" fontSize="36" fontWeight="800" textAnchor="middle" style={{ fontStretch: '75%' }}>
        <text transform={at(L / 2, W, 0, '0.866 0.5 -0.866 0.5', -26, 20)}>{sides[0]}</text>
        <text transform={at(L, W / 2, 0, '0.866 -0.5 0.866 0.5', 26, 20)}>{sides[1]}</text>
        <text transform={at(0, W, H / 2, '1 0 0 1', 0, 12)} textAnchor="end" dx="-10">{sides[2]}</text>
      </g>
    </svg>
  );
};
