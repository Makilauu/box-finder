import { inkOf, patternOf } from './patterns.ts';
import { skinOf } from './skins.ts';

interface Props {
  product: number;
  width?: number;
  height?: number;
  /** Black and white, on a label. */
  mono?: boolean;
  /** With the number of the product, as on its drawing: for lists of five products or more. */
  numbered?: boolean;
}

/** Room for the number, on the left of the rectangle and a little over it. */
const NUMBER = 13;

/** The little rectangle that says how a product is printed in the drawings. */
export const Swatch = ({ product, width = 30, height = 22, mono, numbered }: Props) => {
  const ink = inkOf(mono);
  const left = numbered ? NUMBER : 0;
  return (
    <svg width={left + width} height={height} aria-hidden="true" style={{ flex: 'none' }}>
      <rect
        x={left + 1}
        y="1"
        width={width - 2}
        height={height - 2}
        fill={patternOf(product).name === 'solid' ? ink : skinOf(product, mono).faces[0]}
        stroke={ink}
        strokeWidth="2"
      />
      {numbered && (
        <>
          <circle cx={height / 2} cy={height / 2} r={height / 2 - 1} fill="#fff" stroke={ink} strokeWidth="1.6" />
          <text x={height / 2} y={height / 2 + 4} fontSize={product < 99 ? 11.5 : 9} fontWeight="800" textAnchor="middle" fill={ink}>{product + 1}</text>
        </>
      )}
    </svg>
  );
};
