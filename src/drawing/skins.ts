// The patterns of patterns.ts as SVG fills, for the flat drawings.
import { INK, PATTERNS, type PatternKind, patternOf } from './patterns.ts';

/** Size of a tile on the three faces, and how much the marks are turned. */
const TILES: Record<Exclude<PatternKind, 'plain'>, { size: readonly [number, number, number]; angle: readonly [number, number, number] }> = {
  stripes: { size: [8, 6, 5], angle: [45, -30, 30] },
  dots: { size: [9, 8, 7], angle: [0, 0, 0] },
  grid: { size: [11, 10, 9], angle: [0, 0, 0] },
};

const marks = (kind: Exclude<PatternKind, 'plain'>, size: number, ink: number): string => {
  const part = (size * ink).toFixed(2);
  if (kind === 'dots') return `<circle cx="${size / 2}" cy="${size / 2}" r="${part}" fill="${INK}"/>`;
  const across = `<rect width="${part}" height="${size}" fill="${INK}"/>`;
  return kind === 'grid' ? `${across}<rect width="${size}" height="${part}" fill="${INK}"/>` : across;
};

const tile = (id: string, kind: Exclude<PatternKind, 'plain'>, face: number, paper: string, ink: number, color: string, zoom: number): string => {
  const { size, angle } = TILES[kind];
  const side = size[face];
  return `<pattern id="${id}" width="${side}" height="${side}" patternUnits="userSpaceOnUse" patternTransform="scale(${zoom}) rotate(${angle[face]})">` +
    `<rect width="${side}" height="${side}" fill="${paper}"/>${marks(kind, side, ink).replaceAll(INK, color)}</pattern>`;
};

/**
 * The pattern definitions, needed once in the page (PatternSheet) or in each
 * SVG that leaves it. `zoom` makes the marks finer (0.5) for a small drawing.
 */
export const patternDefs = (zoom = 1): string =>
  PATTERNS.map(({ name, kind, paper, ink }) =>
    (kind === 'plain' ? '' : paper.map((color, face) => tile(`bf-${name}-${face}`, kind, face, color, ink[face], INK, zoom)).join(''))).join('');

/** The same in pure black and white, for label printers, which cannot print a shade. */
export const monoDefs = (): string =>
  PATTERNS.map(({ name, kind, ink }) => {
    if (name === 'solid') return tile('bf-mono-solid-0', 'stripes', 0, '#000', 0.14, '#fff', 1);
    if (name === 'kraft') return [0, 1, 2].map((face) => tile(`bf-mono-kraft-${face}`, 'stripes', face, '#fff', 0.12, '#000', 1.6)).join('');
    return kind === 'plain' ? '' : ink.map((share, face) => tile(`bf-mono-${name}-${face}`, kind, face, '#fff', share, '#000', 1)).join('');
  }).join('');

export interface Skin {
  /** Fills of the top, of the left face and of the right face. */
  faces: readonly [string, string, string];
  edge: string;
}

export const skinOf = (product: number, mono = false): Skin => {
  const { name, kind, paper, edge } = patternOf(product);
  if (mono) {
    if (name === 'solid') return { faces: ['url(#bf-mono-solid-0)', '#000', '#000'], edge: '#fff' };
    if (name === 'white') return { faces: ['#fff', '#fff', '#fff'], edge: '#000' };
    return { faces: [`url(#bf-mono-${name}-0)`, `url(#bf-mono-${name}-1)`, `url(#bf-mono-${name}-2)`], edge: '#000' };
  }
  return {
    edge,
    faces: kind === 'plain' ? paper : [`url(#bf-${name}-0)`, `url(#bf-${name}-1)`, `url(#bf-${name}-2)`],
  };
};
