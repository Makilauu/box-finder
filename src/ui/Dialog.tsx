import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button.tsx';
import styles from './Dialog.module.css';
import { CrossIcon } from './icons.tsx';

interface Props {
  title: string;
  /** Word on the closing button, for screen readers. */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/** The browser's own dialog: it keeps the focus inside, closes with Escape and gives the focus back. */
export const Dialog = ({ title, closeLabel, onClose, children }: Props) => {
  const ref = useRef<HTMLDialogElement>(null);
  // Closed while it is still on the page, whoever removes it: this is when the browser gives the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className={styles.dialog} aria-label={title} onClose={() => !ref.current?.open && onClose()}>
      <div className={styles.head}>
        <h2>{title}</h2>
        <Button look="plain" className={styles.close} aria-label={closeLabel} onClick={() => ref.current?.close()}><CrossIcon /></Button>
      </div>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
};
