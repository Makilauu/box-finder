import type { ReactNode } from 'react';
import { useWide } from './useMedia.ts';
import styles from './Actions.module.css';

/** Actions side by side. On a phone, two by two and as wide as each other; the last one of an odd number takes the whole line. */
export const Actions = ({ className = '', children }: { className?: string; children: ReactNode }) => (
  <div className={`${styles.actions} ${className}`}>{children}</div>
);

/** The look of an action that is a mere link on a computer. On a phone it is a button like its neighbours: a link among them looks out of line. */
export const useLightLook = () => (useWide() ? 'plain' : 'hollow');
