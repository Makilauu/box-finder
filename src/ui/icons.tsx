// Line icons, in the colour of the text around them. Always next to a word or
// inside a button that has a name: they are hidden from screen readers.
import type { ReactNode } from 'react';

const icon = (width: number, height: number, drawing: ReactNode, stroke = 2.6) => () => (
  <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={stroke} style={{ flex: 'none' }}>
    {drawing}
  </svg>
);

export const CrossIcon = icon(18, 18, <path d="M2 2 16 16M16 2 2 16" />);
export const BackIcon = icon(14, 22, <path d="M11 3 3 11 11 19" />, 3);
export const NextIcon = icon(14, 22, <path d="M3 3 11 11 3 19" />, 3);
/** The two arrows printed on boxes that must stay upright. */
export const UprightIcon = icon(26, 24, <path d="M7.5 18V4M2.500 9l5-5 5 5M18.500 18V4M13.500 9l5-5 5 5M2 22.200H24" />);
export const MenuIcon = icon(24, 18, <path d="M1 2H23M1 9H23M1 16H23" />, 3);
