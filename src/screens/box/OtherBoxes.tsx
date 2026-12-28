import { useState } from 'react';
import { useApp } from '../../app/state.ts';
import type { BoxResult, Search } from '../../domain/types.ts';
import { formatMark } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { formatPrice, total } from '../../offer/money.ts';
import { summaryOf } from '../../offer/offerTexts.ts';
import { Button } from '../../ui/Button.tsx';
import { Select } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { boxTexts } from './boxTexts.ts';
import styles from './OtherBoxes.module.css';

interface Props {
  search: Search;
  /** Position in search.results. */
  chosen: number;
  onChoose: (position: number) => void;
  className?: string;
}

const FIRST = 5;
const SORTS = ['fewest', 'room', 'price'] as const;
type Sort = (typeof SORTS)[number];

/** What all the boxes of a result take on the shelf, in the lorry and on the bill of the carrier. */
export const roomTaken = ({ size: { length, width, height }, boxes }: BoxResult): number => length * width * height * boxes;

/** The boxes that work, best first, each a button that shows it. */
export const OtherBoxes = ({ search: { results, order }, chosen, onChoose, className }: Props) => {
  const t = useTexts(boxTexts);
  const language = useLanguage();
  const { unit, currency } = useApp((state) => state.settings);
  const [wanted, setWanted] = useState<Sort>('fewest');
  const [all, setAll] = useState(false);
  const sorts = SORTS.filter((name) => name !== 'price' || results.filter(({ box }) => box.price !== undefined).length >= 2);
  const sort = sorts.includes(wanted) ? wanted : 'fewest';
  const priceOf = ({ box, boxes }: BoxResult) => (box.price === undefined ? null : total(box.price, boxes * order.shipments));
  const ranked = results.map((result, position) => ({ result, position, price: priceOf(result) }));
  // With the same value, the usual order. Those without a price come last.
  if (sort === 'price') ranked.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.position - b.position);
  if (sort === 'room') ranked.sort((a, b) => roomTaken(a.result) - roomTaken(b.result) || a.position - b.position);
  const shown = all ? ranked : ranked.filter(({ position }, i) => i < FIRST || position === chosen);

  return (
    <section className={[styles.others, className].filter(Boolean).join(' ')} aria-labelledby="boxes-that-work">
      <div className={styles.head}>
        <h2 id="boxes-that-work">{t.works}</h2>
        <p>{t.rule[sort]}</p>
        {results.length > 1 && (
          <Select inline label={t.sort} value={sort} onChange={(event) => setWanted(event.target.value as Sort)}>
            {sorts.map((name) => <option key={name} value={name}>{t.sorts[name]}</option>)}
          </Select>
        )}
      </div>
      <ul className={styles.list}>
        {shown.map(({ result, position, price }) => (
          <li key={result.box.id}>
            <button type="button" aria-pressed={position === chosen} onClick={() => onChoose(position)}>
              <Mark as="span" max={36} min={22}>{formatMark(result.size, unit, language)}</Mark>
              <span className={styles.summary}>{summaryOf(result.boxes * order.shipments, result.fill, language)}</span>
              {(result.box.name.trim() || price !== null) && (
                <span className={styles.last}>
                  <span>{result.box.name}</span>
                  {price !== null && <strong>{formatPrice(price, currency, language)}</strong>}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {results.length > FIRST && <Button look="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.seeLess : t.seeAll(results.length)}</Button>}
    </section>
  );
};
