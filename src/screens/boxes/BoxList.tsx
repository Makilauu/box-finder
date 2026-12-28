import { useId, useMemo, useRef, useState } from 'react';
import { bringExamplesBack, changeBox, countExamples } from '../../app/boxesState.ts';
import { MoneyFields } from '../../app/MoneyFields.tsx';
import { updateSettings, useApp } from '../../app/state.ts';
import { sizeOf } from '../../domain/boxes.ts';
import { writeTable } from '../../domain/boxesTable.ts';
import { withoutAccents } from '../../domain/text.ts';
import type { Box } from '../../domain/types.ts';
import { ClosedBox, closedScale } from '../../drawing/ClosedBox.tsx';
import { common } from '../../i18n/common.ts';
import { formatLitres, formatMark, litres } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { readPrice, typedPrice } from '../../offer/money.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { saveFile } from '../../ui/saveFile.ts';
import { Switch } from '../../ui/Switch.tsx';
import { notify } from '../../ui/toast.ts';
import styles from './BoxList.module.css';
import { boxesTexts } from './boxesTexts.ts';

interface Props {
  boxes: readonly Box[];
  nameOfBox: (box: Box) => string;
  onEdit: (id: string) => void;
  onAdd: () => void;
  onImport: () => void;
}

type Sort = 'added' | 'size' | 'volume' | 'price' | 'name';
const SORTS: readonly Sort[] = ['added', 'size', 'volume', 'price', 'name'];
/** From this many boxes, one can search and sort. */
const LONG = 8;

const bySize = (a: Box, b: Box): number => {
  const [x, y] = [sizeOf(a), sizeOf(b)];
  return x.length - y.length || x.width - y.width || x.height - y.height;
};
const ORDER: Record<Sort, (a: Box, b: Box) => number> = {
  added: () => 0,
  size: bySize,
  volume: (a, b) => litres(sizeOf(a)) - litres(sizeOf(b)),
  price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || bySize(a, b),
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || bySize(a, b),
};

const plain = (text: string): string => withoutAccents(text).toLowerCase().replace(/\s*[x*]\s*/g, '×');

/** Id of the button that opens a box in the form. */
export const editId = (box: string): string => `edit-${box}`;

export const BoxList = ({ boxes, nameOfBox, onEdit, onAdd, onImport }: Props) => {
  const t = useTexts(boxesTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const { currency, vat } = useApp((state) => state.settings);
  const [wanted, setWanted] = useState('');
  const [sort, setSort] = useState<Sort>('added');
  const long = boxes.length >= LONG;
  const priced = boxes.some((box) => box.price !== undefined);

  const shown = useMemo(() => {
    const typed = plain(wanted.trim());
    const found = long && typed ? boxes.filter((box) => plain(`${box.name} ${formatMark(sizeOf(box), unit, language)}`).includes(typed)) : boxes;
    return sort === 'added' || !long ? found : [...found].sort(ORDER[sort]);
  }, [boxes, wanted, sort, long, unit, language]);
  const scale = useMemo(() => closedScale(boxes.map(sizeOf)), [boxes]);

  const exportAll = () => {
    if (countExamples(boxes) === boxes.length) notify(t.nothingToExport);
    else saveFile(new Blob([writeTable(boxes, navigator.language, { currency, vat })], { type: 'text/csv;charset=utf-8' }), 'boxes.csv');
  };

  return (
    <Panel
      className={styles.panel}
      actions={(
        <>
          <Button look="solid" onClick={onAdd}>{t.add}</Button>
          <Button onClick={onImport}>{t.import}</Button>
          <Button onClick={exportAll}>{t.export}</Button>
          <MoneyFields
            currency={currency}
            vat={vat}
            onChange={(change, message) => {
              updateSettings(change);
              if (priced) notify(message);
            }}
          />
        </>
      )}
    >
      {countExamples(boxes) > 0 && <p className={styles.examples}>{t.examples}</p>}
      {long && (
        <div className={styles.search}>
          <Field label={t.find} type="search" value={wanted} onChange={(event) => setWanted(event.target.value)} />
          <Select label={t.sort} value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            {SORTS.map((name) => <option key={name} value={name}>{t.sorts[name]}</option>)}
          </Select>
        </div>
      )}
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t.size(words.unitsInText[unit])}</th>
            <th scope="col">{t.volume}</th>
            <th scope="col">{t.price(currency)}</th>
            <th scope="col">{t.inUse}</th>
            <th scope="col"><span className="unseen">{t.edit}</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((box) => <Row key={box.id} box={box} name={nameOfBox(box)} scale={scale} onEdit={() => onEdit(box.id)} />)}
        </tbody>
      </table>
      {boxes.length === 0 && <p className={styles.examples}>{t.emptyList} <Button look="plain" onClick={bringExamplesBack}>{t.bringExamples}</Button></p>}
      {boxes.length > 0 && shown.length === 0 && <p className={styles.examples}>{t.noneFound}</p>}
    </Panel>
  );
};

const Row = ({ box, name, scale, onEdit }: { box: Box; name: string; scale: number; onEdit: () => void }) => {
  const t = useTexts(boxesTexts);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const size = sizeOf(box);
  return (
    <tr data-off={!box.visible || undefined}>
      <th scope="row">
        <div className={styles.box}>
          <ClosedBox size={size} scale={scale} />
          <span className={styles.size}>
            <Mark as="span" max={34} min={20}>{formatMark(size, unit, language)}</Mark>
            {box.name.trim() && <span className={styles.name}>{box.name}</span>}
          </span>
        </div>
      </th>
      <td className={styles.volume}>{`${formatLitres(litres(size), language)}\u00a0L`}</td>
      <td className={styles.price}><PriceField box={box} label={t.priceNamed(name)} /></td>
      <td className={styles.use}><Switch checked={box.visible} onChange={(visible) => changeBox(box.id, { visible })} label={t.inUseNamed(name)} /></td>
      <td className={styles.edit}><Button look="plain" id={editId(box.id)} aria-label={t.editNamed(name)} onClick={onEdit}>{t.edit}</Button></td>
    </tr>
  );
};

/** Saved as it is typed, as soon as it is a price. What ends up not being one stays in the field, is marked, and leaves the price as it was. */
const PriceField = ({ box, label }: { box: Box; label: string }) => {
  const language = useLanguage();
  const currency = useApp((state) => state.settings.currency);
  const [typed, setTyped] = useState<string | null>(null);
  const t = useTexts(boxesTexts);
  const saidId = useId();
  /** The price before one began to type: "3.90" is a price of francs until the "€" comes. */
  const before = useRef(box.price);
  const text = typed ?? typedPrice(box.price, currency, language);
  const wrong = readPrice(text, currency).state === 'wrong';
  return (
    <>
      <Input
        inputMode="decimal"
        aria-label={label}
        placeholder={t.priceWord}
        value={text}
        invalid={wrong}
        aria-describedby={wrong ? saidId : undefined}
        onChange={(event) => {
          if (typed === null) before.current = box.price;
          setTyped(event.target.value);
          const read = readPrice(event.target.value, currency);
          changeBox(box.id, { price: read.state === 'ok' ? read.price : read.state === 'empty' ? undefined : before.current });
        }}
        onBlur={() => {
          if (!wrong) setTyped(null);
        }}
      />
      {wrong && <span id={saidId} className={styles.wrong}>{t.badPriceKept(typedPrice(box.price, currency, language))}</span>}
    </>
  );
};
