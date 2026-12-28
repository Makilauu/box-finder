import styles from './Switch.module.css';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What it turns on, with the name of the thing: "Offer the 60×40×40". */
  label: string;
}

export const Switch = ({ checked, onChange, label }: Props) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} className={styles.switch} onClick={() => onChange(!checked)}>
    <span className={styles.track}><span className={styles.knob} /></span>
  </button>
);
