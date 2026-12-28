import { useMemo, type CSSProperties } from 'react';
import { INK } from '../drawing/patterns.ts';
import { qrPath } from '../drawing/qr.ts';

interface Props {
  /** What the code opens. */
  value: string;
  /** What it is for, written under it: "Scan it to pack step by step". */
  label: string;
  /** Width aimed at, in pixels, white margin included. The squares always take whole pixels: a blurred code is hard to read. */
  size: number;
  /** With more squares than this on a side, nothing is shown. */
  most?: number;
  color?: string;
}

const MARGIN = 2;

/** A QR code and what it is for, or nothing when the address is too long for one: never the only way to go somewhere. */
export const QrCode = ({ value, label, size, most = Infinity, color = INK }: Props) => {
  const code = useMemo(() => qrPath(value), [value]);
  if (!code || code.side > most) return null;
  const squares = code.side + 2 * MARGIN;
  const width = squares * Math.max(2, Math.round(size / squares));
  return (
    <>
      <svg width={width} height={width} viewBox={`${-MARGIN} ${-MARGIN} ${squares} ${squares}`} role="img" aria-label={label} shapeRendering="crispEdges" style={{ flex: 'none', background: '#fff', '--squares': squares } as CSSProperties}>
        <path d={code.path} fill={color} />
      </svg>
      <p aria-hidden="true">{label}</p>
    </>
  );
};
