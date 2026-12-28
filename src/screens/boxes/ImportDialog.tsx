import { useMemo, useState, type DragEvent } from 'react';
import { countExamples, importBoxes } from '../../app/boxesState.ts';
import { useApp } from '../../app/state.ts';
import { sizeOf } from '../../domain/boxes.ts';
import { boxesOf, MOST_LINES, oldPrices, type ReadLine, readTable } from '../../domain/boxesTable.ts';
import { type Currency, type LengthUnit, UNITS } from '../../domain/types.ts';
import { common } from '../../i18n/common.ts';
import { formatMark, formatNumber } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { formatPrice } from '../../offer/money.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Select } from '../../ui/Field.tsx';
import { notify } from '../../ui/toast.ts';
import { boxesTexts } from './boxesTexts.ts';
import styles from './ImportDialog.module.css';

const BIGGEST_FILE = 3_000_000;
const SHOWN = 200;

/** A list of boxes from a spreadsheet. What each line will do is shown before anything changes. */
export const ImportDialog = ({ onClose }: { onClose: () => void }) => {
  const t = useTexts(boxesTexts);
  const words = useTexts(common);
  const boxes = useApp((state) => state.boxes);
  const language = useLanguage();
  const { unit: usualUnit, currency, vat } = useApp((state) => state.settings);
  const [text, setText] = useState('');
  /** Why nothing could be taken from the last file. */
  const [badFile, setBadFile] = useState<'tooBig' | 'unreadable' | 'empty' | null>(null);
  const [unit, setUnit] = useState<LengthUnit>(usualUnit);
  const reading = useMemo(() => (text.trim() ? readTable(text, boxes, unit) : null), [text, boxes, unit]);
  const lines = reading?.state === 'ok' ? reading.lines : [];
  const found = boxesOf(lines);
  // The file may say in which money its prices are: then the whole list follows, and the offers with it.
  const priced = reading?.state === 'ok' && lines.some((line) => line.state !== 'refused' && !line.badPrice && line.box.price !== undefined);
  const money = { currency: (priced && reading.currency) || currency, vat: (priced && reading.vat) || vat };
  const otherMoney = money.currency !== currency || money.vat !== vat;
  const kept = otherMoney ? oldPrices(boxes, lines).length : 0;

  const open = async (file: File | undefined) => {
    if (!file) return;
    const tooBig = file.size > BIGGEST_FILE;
    const content = tooBig ? null : await file.arrayBuffer().then(decode, () => null);
    setText(content ?? '');
    setBadFile(tooBig ? 'tooBig' : content === null ? 'unreadable' : content.trim() ? null : 'empty');
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    void open(event.dataTransfer.files[0]);
  };
  const confirm = () => {
    const examples = countExamples(boxes);
    const said = [t.csv.done(found.length), examples > 0 && t.examplesGone, kept > 0 && t.csv.kept(kept)].filter(Boolean).join(' ');
    notify(said, { label: words.undo, run: importBoxes(found, money) });
    onClose();
  };
  const trouble = badFile ? t.csv[badFile] : reading && reading.state !== 'ok' ? t.csv[reading.state] : '';

  return (
    <Dialog title={t.csv.title} closeLabel={words.close} onClose={onClose}>
      {/* Dropping a file is a shortcut: the button does the same with a keyboard. */}
      <div className={styles.import} onDragOver={(event) => event.preventDefault()} onDrop={drop} role="presentation">
        <p>{t.csv.help}</p>
        <label className={styles.file}>
          <input
            type="file"
            className="unseen"
            accept=".csv,.txt,.tsv,text/csv,text/plain"
            onChange={(event) => {
              void open(event.target.files?.[0]);
              event.target.value = ''; // the same file, once corrected, can be chosen again
            }}
          />
          <span>{t.csv.choose}</span>
        </label>
        <label className={styles.paste}>
          {t.csv.paste}
          <textarea
            rows={reading ? 3 : 6}
            value={text}
            placeholder={t.csv.example}
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              setBadFile(null);
            }}
          />
        </label>
        <p className={styles.trouble} role="alert">{trouble}</p>
        {reading?.state === 'ok' && (
          <>
            {reading.assumedUnit && (
              <Select inline label={<strong>{t.csv.unit}</strong>} value={unit} onChange={(event) => setUnit(event.target.value as LengthUnit)}>
                {UNITS.map((name) => <option key={name} value={name}>{words.unitNames[name]}</option>)}
              </Select>
            )}
            {reading.unused.length > 0 && <p>{t.csv.unused(reading.unused.map(({ heading, position }) => heading || t.csv.column(position)))}</p>}
            {otherMoney && <p className={styles.count}>{t.csv.money(`${money.currency}, ${words.vat[money.vat]}`)}{kept > 0 && ` ${t.csv.kept(kept)}`}</p>}
            {reading.cut && <p className={styles.count}>{t.csv.cut(formatNumber(MOST_LINES, language))}</p>}
            <p className={styles.count} role="status">
              {t.csv.result(count(lines, 'new'), count(lines, 'replaces'), count(lines, 'refused'))}
            </p>
            <ul className={styles.lines}>
              {/* The refused ones first: they are what one must look at. */}
              {[...lines].sort((a, b) => Number(b.state === 'refused') - Number(a.state === 'refused')).slice(0, SHOWN).map((line) => <Line key={line.line} line={line} currency={money.currency} />)}
            </ul>
            {lines.length > SHOWN && <p>{t.csv.more(lines.length - SHOWN)}</p>}
            {found.length > 0 && <Button look="solid" size="big" wide onClick={confirm}>{t.csv.confirm(found.length)}</Button>}
          </>
        )}
      </div>
    </Dialog>
  );
};

const count = (lines: readonly ReadLine[], state: ReadLine['state']): number => lines.filter((line) => line.state === state).length;

/** Spreadsheets write UTF-8, UTF-16 or the old Windows code page: the wrong one would turn "é" into "Ã©". */
const decode = (bytes: ArrayBuffer): string => {
  const [first, second] = new Uint8Array(bytes.slice(0, 2));
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
};

const Line = ({ line, currency }: { line: ReadLine; currency: Currency }) => {
  const t = useTexts(boxesTexts);
  const language = useLanguage();
  if (line.state === 'refused') {
    const { refusal } = line;
    const why = refusal.why === 'size' ? t.csv.why.size(t.csv.sides[refusal.column], refusal.cell)
      : refusal.why === 'unit' ? t.csv.why.unit(refusal.cell)
        : refusal.why === 'twice' ? t.csv.why.twice(refusal.line) : t.csv.why.tooMany;
    return <li data-refused><strong>{t.csv.refused}</strong> <span>{t.csv.line(line.line, line.name, why)}</span></li>;
  }
  const { box } = line;
  return (
    <li>
      <strong>{t.csv[line.state]}</strong>
      <span>
        {formatMark(sizeOf(box), box.unit, language)} {box.unit}{box.name && `, ${box.name}`}{box.price !== undefined && `, ${formatPrice(box.price, currency, language)}`}
        {line.badPrice && <em> ({t.csv.noPrice(line.badPrice)})</em>}
      </span>
    </li>
  );
};
