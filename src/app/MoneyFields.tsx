import { CURRENCIES, type Currency, type Vat } from '../domain/types.ts';
import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { Select } from '../ui/Field.tsx';
import styles from './MoneyFields.module.css';

interface Props {
  currency: Currency;
  vat: Vat;
  /** Comes with what to say: the figures stay, but no longer mean the same. */
  onChange: (change: { currency: Currency } | { vat: Vat }, message: string) => void;
}

/** What the prices are in, wherever they are typed. */
export const MoneyFields = ({ currency, vat, onChange }: Props) => {
  const words = useTexts(common);
  return (
    <div className={styles.money}>
      <Select
        inline
        label={words.pricesIn}
        value={currency}
        onChange={(event) => {
          const next = event.target.value as Currency;
          onChange({ currency: next }, words.currencyChanged(next));
        }}
      >
        {CURRENCIES.map((name) => <option key={name}>{name}</option>)}
      </Select>
      <Select
        inline
        aria-label={words.vatLabel}
        value={vat}
        onChange={(event) => {
          const next = event.target.value as Vat;
          onChange({ vat: next }, words.vatChanged[next]);
        }}
      >
        <option value="excluded">{words.vat.excluded}</option>
        <option value="included">{words.vat.included}</option>
      </Select>
    </div>
  );
};
