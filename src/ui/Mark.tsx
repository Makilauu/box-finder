import { Fragment, type CSSProperties } from 'react';
import styles from './Mark.module.css';

interface Props {
  children: string;
  /** Smaller than the title of a screen, inside a card for instance. */
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  /** Largest and smallest letters allowed, in pixels. */
  max?: number;
  min?: number;
  className?: string;
}

/** Widths of the condensed Archivo used here, as a share of the height of the letters. Measured in the font. */
const WIDTHS: readonly [width: number, characters: string][] = [
  [0.21, "'’"], [0.23, '.,:;ilîïj'], [0.26, '-!IÎ'], [0.29, '/frt'], [0.37, '()'], [0.4, '17$svyz'], [0.43, 'Fcçg'],
  [0.49, 'EÉÈÊSTZPV€£'], [0.53, '×+RAUÀBDKXYCHN'], [0.57, '&GOQÔ'], [0.64, 'wm'], [0.71, 'Mœ'], [0.74, 'W%'],
];
const USUAL = 0.45;
/** Letters that go below the line: what comes next must not touch them. */
const DEEP = /[gjpqyç,;]/;
/** Same values as in Mark.module.css. */
const LETTER_SPACING = -0.02;
const WORD_SPACE = 0.124 + 0.08;

const widthOf = (text: string): number =>
  [...text].reduce((sum, c) =>
    sum + LETTER_SPACING + (/\s/.test(c) ? WORD_SPACE : (WIDTHS.find(([, characters]) => characters.includes(c))?.[0] ?? USUAL)), 0);

/**
 * The large printing of the box: "60×40×40", "17 items". The letters are as
 * large as the width allows, whatever is written, and never leave the screen:
 * when even the smallest letters are too wide, it breaks after a × or a word.
 */
export const Mark = ({ children, as: Tag = 'h1', max = 218, min = 40, className }: Props) => {
  const parts = children.split('×');
  const style = { '--ems': (widthOf(children) * 1.015).toFixed(3), '--max': `${max}px`, '--min': `${min}px` } as CSSProperties;
  return (
    <span className={[styles.room, className].filter(Boolean).join(' ')}>
      <Tag className={styles.mark} data-deep={DEEP.test(children) || undefined} style={style} tabIndex={Tag === 'h1' ? -1 : undefined}>
        {parts.length === 1 ? children : parts.map((part, i) => (
          // The parts of one mark never move: the position is a sound key.
          <Fragment key={i}>{i > 0 && <>×<wbr /></>}<span className={styles.part}>{part}</span></Fragment>
        ))}
      </Tag>
    </span>
  );
};
