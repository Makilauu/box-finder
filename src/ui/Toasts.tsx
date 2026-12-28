import { type FocusEvent, type MouseEvent, useRef } from 'react';
import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { CrossIcon } from './icons.tsx';
import { dismiss, useToasts } from './toast.ts';
import styles from './Toasts.module.css';

export const Toasts = () => {
  const toasts = useToasts();
  const words = useTexts(common);
  /** Where one was before coming to a message. */
  const place = useRef<HTMLElement | null>(null);
  const remember = ({ relatedTarget }: FocusEvent) => {
    if (!relatedTarget?.closest('[role=status]')) place.current = relatedTarget as HTMLElement | null;
  };
  /** With the keyboard, one goes on from there. Not with a finger: on a phone, a field that gets the focus opens the keyboard. */
  const close = (id: number, { currentTarget }: MouseEvent) => {
    const isKeyboard = currentTarget.matches(':focus-visible');
    dismiss(id);
    if (isKeyboard) (place.current?.isConnected ? place.current : document.querySelector('h1'))?.focus();
  };
  return (
    <div className={styles.toasts} role="status" aria-live="polite" data-screen-only>
      {toasts.map(({ id, text, action }) => (
        <div key={id} className={styles.toast}>
          <span>{text}</span>
          {action && (
            <button
              type="button"
              onFocus={remember}
              onClick={(event) => {
                action.run();
                close(id, event);
              }}
            >
              {action.label}
            </button>
          )}
          <button type="button" className={styles.close} aria-label={words.close} onFocus={remember} onClick={(event) => close(id, event)}><CrossIcon /></button>
        </div>
      ))}
    </div>
  );
};
