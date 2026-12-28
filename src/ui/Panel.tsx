import type { ReactNode } from 'react';
import styles from './Panel.module.css';

interface Props {
  title?: ReactNode;
  /** Small controls on the right of the title, or on their own. */
  actions?: ReactNode;
  /** Under the content, behind a thick rule. */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** A white label stuck on the cardboard: where data and forms are. */
export const Panel = ({ title, actions, footer, children, className }: Props) => (
  <section className={[styles.panel, className].filter(Boolean).join(' ')}>
    {(title || actions) && (
      <div className={styles.head}>
        {title && <h2 className={styles.title}>{title}</h2>}
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    )}
    {children}
    {footer && <div className={styles.foot}>{footer}</div>}
  </section>
);
