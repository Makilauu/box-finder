import type { ReactNode } from 'react';
import styles from './Notice.module.css';

/** Something the user must know before going on: a result out of date, a browser that does not save. */
export const Notice = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className={styles.notice} role="status">
    <p>{children}</p>
    {action}
  </div>
);
