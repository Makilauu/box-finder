// How each product is printed. Products are told apart by a pattern, never by
// a colour alone. One list for every drawing: the 3D scene and the flat ones.

export const INK = '#1a2235';
/** The ink of a drawing. `mono`: pure black, for label printers, which cannot print a shade. */
export const inkOf = (mono = false): string => (mono ? '#000' : INK);
export const KRAFT = '#cda577';

/** Inside of the box, from the back flaps to the floor. */
export const INSIDE = {
  flapLeft: '#ddbb92',
  flapRight: '#d2ac7d',
  wallLeft: '#b68b59',
  wallRight: '#a67b4a',
  floor: '#c79e6c',
};

/** What can be printed on a piece. */
export const PATTERN_KINDS = ['plain', 'stripes', 'dots', 'grid'] as const;
export type PatternKind = (typeof PATTERN_KINDS)[number];

export interface PrintPattern {
  name: string;
  kind: PatternKind;
  /** Paper colour of the top, of the front and back, of the sides. */
  paper: readonly [string, string, string];
  /** Share of ink on those three faces (radius of the dot for 'dots'). */
  ink: readonly [number, number, number];
  /** Edges of the piece. */
  edge: string;
}

const KRAFT_LIGHT = ['#e7cda8', '#ddbe94', '#c79e6c'] as const;
const WHITE = ['#ffffff', '#f1e3ce', '#dcc5a2'] as const;

/**
 * Only patterns that can still be told apart on a small piece, the clearest first. Others were tried and left out:
 * with a chequerboard or wide bands, one piece looks like several.
 */
export const PATTERNS: readonly PrintPattern[] = [
  { name: 'solid', kind: 'plain', paper: ['#46506b', '#1a2235', '#0a0e19'], ink: [0, 0, 0], edge: KRAFT },
  { name: 'stripes', kind: 'stripes', paper: KRAFT_LIGHT, ink: [0.3, 0.4, 0.54], edge: INK },
  { name: 'white', kind: 'plain', paper: ['#ffffff', '#f3e7d6', '#dcc6a6'], ink: [0, 0, 0], edge: INK },
  { name: 'dots', kind: 'dots', paper: WHITE, ink: [0.21, 0.26, 0.33], edge: INK },
  { name: 'kraft', kind: 'plain', paper: KRAFT_LIGHT, ink: [0, 0, 0], edge: INK },
  { name: 'grid', kind: 'grid', paper: WHITE, ink: [0.14, 0.18, 0.24], edge: INK },
];

/** The pattern of a product. After the last one, they start again: from there on the number tells them apart. */
export const patternOf = (product: number): PrintPattern => PATTERNS[product % PATTERNS.length];

/** From this many products in an order, each one has a number: on the drawings, and in the lists next to them. */
export const NUMBERED_FROM = 5;
