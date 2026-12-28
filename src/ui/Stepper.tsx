import { type CSSProperties, useState } from 'react';
import styles from './Stepper.module.css';

interface Props {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  /** What is counted: "Number of boxes". */
  label: string;
  less: string;
  more: string;
}

/** Minus, a number one can also type, plus. */
export const Stepper = ({ value, onChange, min = 1, max, label, less, more }: Props) => {
  /** What is in the field while one types. It may be empty for a moment: the last good number still counts, and comes back. */
  const [typed, setTyped] = useState<string | null>(null);
  const shown = typed ?? String(value);
  const step = (by: number) => {
    setTyped(null);
    onChange(Math.min(max, Math.max(min, value + by)));
  };
  return (
    <div className={styles.stepper} role="group" aria-label={label} style={{ '--digits': shown.length } as CSSProperties}>
      <button type="button" onClick={() => step(-1)} disabled={value <= min} aria-label={less}>−</button>
      <input
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={shown}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '');
          const number = Math.min(max, Number(digits));
          setTyped(digits && String(number));
          if (number >= min) onChange(number);
        }}
        onFocus={(event) => event.target.select()}
        onBlur={() => setTyped(null)}
      />
      <button type="button" onClick={() => step(1)} disabled={value >= max} aria-label={more}>+</button>
    </div>
  );
};
