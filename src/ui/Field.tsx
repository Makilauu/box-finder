import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import styles from './Field.module.css';

type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

/**
 * The bare input. Sizes, quantities and prices are plain text with
 * inputMode="decimal", never type="number": the browser would swallow commas,
 * change the value with the mouse wheel and mangle what is pasted.
 */
export const Input = ({ invalid, className, ...rest }: InputProps) => (
  <input
    type="text"
    autoComplete="off"
    spellCheck={false}
    {...rest}
    aria-invalid={invalid || undefined}
    className={[styles.input, className].filter(Boolean).join(' ')}
  />
);

interface FieldProps extends InputProps {
  label: ReactNode;
  /** What is wrong with the value, in words. Shown under the field and read out. */
  error?: string;
  /** Something to know about it, shown the same way. */
  help?: string;
  /** Label on the left of the input instead of above it. */
  inline?: boolean;
}

/** An input with its label. */
export const Field = ({ label, error, help, inline, id, className, ...rest }: FieldProps) => {
  const made = useId();
  const inputId = id ?? made;
  const said = error ?? help;
  return (
    <div className={[inline ? styles.inline : styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={inputId} className={styles.label}>{label}</label>
      <Input {...rest} id={inputId} invalid={Boolean(error) || rest.invalid} aria-describedby={said ? `${inputId}-said` : rest['aria-describedby']} />
      {said && <span id={`${inputId}-said`} className={styles.said}>{said}</span>}
    </div>
  );
};

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Leave out only with an aria-label, when what is around already says it. */
  label?: ReactNode;
  inline?: boolean;
}

export const Select = ({ label, inline, id, className, children, ...rest }: SelectProps) => {
  const made = useId();
  const selectId = id ?? made;
  return (
    <div className={[inline ? styles.inline : styles.field, className].filter(Boolean).join(' ')}>
      {label && <label htmlFor={selectId} className={styles.label}>{label}</label>}
      <select {...rest} id={selectId} className={[styles.input, styles.select].join(' ')}>{children}</select>
    </div>
  );
};
