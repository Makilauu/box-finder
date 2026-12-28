import { type ClipboardEvent, type KeyboardEvent, memo, type ReactNode } from 'react';
import { appStore, setDraft } from '../../app/state.ts';
import { splitSizes } from '../../domain/measure.ts';
import { isBlank, MAX_NAME, MAX_TEXT, NEEDED, type Needed } from '../../domain/order.ts';
import { changeLine } from '../../domain/orderEdit.ts';
import { type DraftLine, type LengthUnit, SIDES } from '../../domain/types.ts';
import { Swatch } from '../../drawing/Swatch.tsx';
import { common, nameOf } from '../../i18n/common.ts';
import { useTexts } from '../../i18n/language.tsx';
import { Input } from '../../ui/Field.tsx';
import { CrossIcon, NextIcon, UprightIcon } from '../../ui/icons.tsx';
import { fieldId, problemId } from './ids.ts';
import styles from './OrderRow.module.css';
import { orderTexts } from './orderTexts.ts';
import { problemText } from './problemText.ts';

interface Props {
  line: DraftLine;
  /** Position among the products: its pattern and its number. */
  position: number;
  numbered: boolean;
  unit: LengthUnit;
  /** What is missing or unreadable, as "width quantity": a text, so that the other rows are not drawn again. */
  wrong: string;
  /** On a phone, one product is open at a time. */
  open: boolean;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}

/** One product of the order. */
export const OrderRow = memo(({ line, position, numbered, unit, wrong, open, onOpen, onRemove }: Props) => {
  const t = useTexts(orderTexts);
  const words = useTexts(common);
  const name = nameOf(line.name, position, words);
  const fields = wrong ? (wrong.split(' ') as Needed[]) : [];
  const swatch = (small: boolean) => <Swatch product={position} numbered={numbered && !isBlank(line)} width={small ? 26 : 30} height={small ? 20 : 22} />;

  return (
    <li className={styles.row}>
      {open ? (
        <div className={styles.fields} role="group" aria-label={name} id={fieldId(line.id, 'product')} tabIndex={-1}>
          <NameField line={line} position={position} placeholder={words.product(position + 1)}>{swatch(false)}</NameField>
          {NEEDED.map((field) => (
            <NumberField
              key={field}
              line={line}
              field={field}
              unit={unit}
              word={field === 'quantity' ? t.items : words[field]}
              name={name}
              problem={fields.includes(field) ? problemId(line.id) : undefined}
            />
          ))}
          <button type="button" className={styles.upright} aria-pressed={line.upright} aria-label={`${t.upright}, ${name}`} onClick={() => change(line.id, { upright: !line.upright })}>
            <UprightIcon />
            <span className={styles.word}>{t.upright}</span>
          </button>
          <button type="button" className={styles.remove} aria-label={t.removeNamed(name)} onClick={() => onRemove(line.id)}>
            <CrossIcon />
            <span className={styles.word}>{t.remove}</span>
          </button>
        </div>
      ) : (
        <Summary line={line} name={name} unit={words.units[unit]} onOpen={onOpen}>{swatch(true)}</Summary>
      )}
      {fields.length > 0 && <p id={problemId(line.id)} className={styles.problem}>{problemText(line, fields, name, t)}</p>}
    </li>
  );
});

interface SummaryProps {
  line: DraftLine;
  name: string;
  unit: string;
  onOpen: (id: string) => void;
  children: ReactNode;
}

/** On a phone: a product that is not being edited, in one line. */
const Summary = ({ line, name, unit, onOpen, children }: SummaryProps) => {
  const t = useTexts(orderTexts);
  const size = SIDES.some((side) => line[side].trim()) ? `${SIDES.map((side) => line[side].trim() || '?').join(' × ')} ${unit}` : t.noSize;
  return (
    <button type="button" className={styles.summary} onClick={() => onOpen(line.id)}>
      {children}
      <span className={styles.about}>
        <strong><span className="unseen">{t.edit} </span>{name}</strong>{' '}
        <span>{size}</span>
      </span>{' '}
      <strong className={styles.quantity}><span className="unseen">{t.items} </span>{line.quantity.trim() || '?'}</strong>
      <span className={styles.chevron}><NextIcon /></span>
    </button>
  );
};

const change = (id: string, changes: Partial<DraftLine>) => setDraft(changeLine(appStore.get().draft, id, changes));

interface NameProps {
  line: DraftLine;
  position: number;
  placeholder: string;
  children: ReactNode;
}

/** The name, on as many lines as it needs. The hidden copy in data-text gives the field its height. */
const NameField = ({ line, position, placeholder, children }: NameProps) => {
  const t = useTexts(orderTexts);
  // Enter looks for the box, as in the other fields.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };
  return (
    <div className={styles.name}>
      {children}
      <span className={styles.grow} data-text={line.name || placeholder}>
        <textarea
          id={fieldId(line.id, 'name')}
          rows={1}
          maxLength={MAX_NAME}
          autoComplete="off"
          spellCheck={false}
          aria-label={t.nameOf(position + 1)}
          placeholder={placeholder}
          value={line.name}
          onChange={(event) => change(line.id, { name: event.target.value.replace(/\s*\n\s*/g, ' ') })}
          onKeyDown={onKeyDown}
        />
      </span>
    </div>
  );
};

interface NumberProps {
  line: DraftLine;
  field: Needed;
  unit: LengthUnit;
  word: string;
  name: string;
  /** Id of the text that says what is wrong with it. */
  problem?: string;
}

/** Beyond this many characters, the figures are written narrower: 11.811, 3 15/16, 300 mm. */
const FITS = 5;

const NumberField = ({ line, field, unit, word, name, problem }: NumberProps) => {
  const value = line[field];
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const sizes = field === 'quantity' ? null : splitSizes(event.clipboardData.getData('text'), unit);
    if (!sizes) return;
    event.preventDefault();
    change(line.id, { length: sizes[0], width: sizes[1], height: sizes[2] });
  };
  return (
    <div className={styles.number}>
      <label className={styles.word} htmlFor={fieldId(line.id, field)}>{word}</label>
      <Input
        id={fieldId(line.id, field)}
        className={value.length > FITS ? styles.narrow : undefined}
        inputMode={field === 'quantity' ? 'numeric' : 'decimal'}
        maxLength={MAX_TEXT}
        aria-label={`${word}, ${name}`}
        aria-describedby={problem}
        invalid={problem !== undefined}
        value={value}
        onChange={(event) => change(line.id, { [field]: event.target.value })}
        onPaste={onPaste}
      />
    </div>
  );
};
