import { useMemo } from 'react';
import type { Size } from '../domain/types.ts';
import type { PlacedItem } from '../packing/types.ts';
import { drawBox, type BoxDrawingOptions, type Shape } from './boxDrawing.ts';
import { INK, inkOf } from './patterns.ts';

interface Props extends BoxDrawingOptions {
  size: Size;
  items: readonly PlacedItem[];
  /** What the drawing shows, in words. Leave out when a text next to it already says it. */
  label?: string;
  className?: string;
}

const ShapeElement = ({ shape, ink }: { shape: Shape; ink: string }) => {
  if (shape.kind === 'caption') {
    return <text x={shape.x} y={shape.y} fontSize={shape.size} fontWeight={800} textAnchor="middle" fill={ink}>{shape.text}</text>;
  }
  if (shape.kind === 'polygon') {
    return <polygon points={shape.points} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} />;
  }
  if (shape.kind === 'line') {
    return <polyline points={shape.points} fill="none" stroke={shape.stroke} strokeWidth={shape.width} />;
  }
  return (
    <>
      <circle cx={shape.x} cy={shape.y} r={shape.r} fill="#fff" stroke={ink} strokeWidth={1.6} />
      <text x={shape.x} y={shape.y + shape.r * 0.36} fontSize={shape.r * 1.1} fontWeight={800} textAnchor="middle" fill={ink}>
        {shape.text}
      </text>
    </>
  );
};

/** For drawings made elsewhere, inside their own <svg>. The order never changes within a drawing: the position is a sound key. */
export const Shapes = ({ shapes, ink = INK }: { shapes: readonly Shape[]; ink?: string }) => shapes.map((shape, i) => <ShapeElement key={i} shape={shape} ink={ink} />);

/** An open box with its products, drawn from a corner. Needs a PatternSheet somewhere in the page. */
export const BoxDrawing = ({ size, items, label, className, ...options }: Props) => {
  const { width, height, maxScale, line, mono, numbered } = options;
  const { shapes } = useMemo(
    () => drawBox(size, items, { width, height, maxScale, line, mono, numbered }),
    [size, items, width, height, maxScale, line, mono, numbered],
  );
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <Shapes shapes={shapes} ink={inkOf(mono)} />
    </svg>
  );
};
