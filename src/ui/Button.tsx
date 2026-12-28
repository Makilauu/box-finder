import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface Look {
  /** solid: the one thing to do here. hollow: the other choices. plain: a link in the text. */
  look?: 'solid' | 'hollow' | 'plain';
  size?: 'normal' | 'big';
  /** Takes the whole width it is given. */
  wide?: boolean;
}

const classes = ({ look = 'hollow', size = 'normal', wide }: Look, extra?: string): string =>
  [styles.button, styles[look], size === 'big' && styles.big, wide && styles.wide, extra].filter(Boolean).join(' ');

export const Button = ({ look, size, wide, className, ...rest }: Look & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...rest} className={classes({ look, size, wide }, className)} />
);

/** Looks like a button, goes somewhere: a link for the browser and for screen readers. */
export const ButtonLink = ({ look, size, wide, className, children, ...rest }: Look & AnchorHTMLAttributes<HTMLAnchorElement>) => (
  <a {...rest} className={classes({ look, size, wide }, className)}>{children}</a>
);
