import { useState } from 'react';
import { gapOf, setDraft, setGap, useApp } from '../../app/state.ts';
import { parseCount, parseGap } from '../../domain/measure.ts';
import { MAX_TEXT } from '../../domain/order.ts';
import type { LengthUnit } from '../../domain/types.ts';
import { common } from '../../i18n/common.ts';
import { formatLength } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { Field } from '../../ui/Field.tsx';
import { GAP_ID, problemId, SHIPMENTS_ID } from './ids.ts';
import { orderTexts } from './orderTexts.ts';
import styles from './Shipping.module.css';

/** The gap at the walls, as it is typed. It stays from one order to the next. */
export const useGap = () => {
  const unit = useApp((state) => state.settings.unit);
  const margin = useApp(gapOf);
  const language = useLanguage();
  const [typed, setTyped] = useState<{ text: string; unit: LengthUnit; margin: number } | null>(null);
  const change = (text: string) => {
    const read = parseGap(text, unit);
    if (read !== null) setGap(read);
    setTyped({ text, unit, margin: read ?? margin });
  };
  const kept = formatLength(margin, unit, language);
  // In another unit than the one it was typed in, it is written again, like the sizes.
  const text = typed?.unit === unit && typed.margin === margin ? typed.text : kept;
  return {
    text,
    change,
    /** The last value that could be read: the one in use. */
    kept,
    wrong: parseGap(text, unit) === null,
    /** After a change of unit: the number typed a moment ago, in the unit of now. A gap set another day stays the same length. */
    keepNumber: () => {
      if (typed?.margin === margin) change(typed.text);
    },
  };
};

interface Props {
  /** The number of shipments could not be read at the last search. */
  wrong: boolean;
  /** Items of one shipment. */
  items: number;
  gap: ReturnType<typeof useGap>;
}

/** What counts for the whole order: how many times it is sent, and the gap at the walls of the box. */
export const Shipping = ({ wrong, items, gap }: Props) => {
  const t = useTexts(orderTexts);
  const words = useTexts(common);
  const draft = useApp((state) => state.draft);
  const settingsUnit = useApp((state) => state.settings.unit);
  const shipments = parseCount(draft.shipments) ?? 1;

  return (
    <div className={styles.shipping}>
      <Field
        inline
        id={SHIPMENTS_ID}
        label={t.shipments}
        inputMode="numeric"
        maxLength={MAX_TEXT}
        value={draft.shipments}
        invalid={wrong}
        aria-describedby={wrong ? problemId(SHIPMENTS_ID) : undefined}
        onChange={(event) => setDraft({ ...draft, shipments: event.target.value })}
        className={styles.setting}
      />
      <Field
        inline
        id={GAP_ID}
        label={t.gap(words.unitsInText[settingsUnit])}
        inputMode="decimal"
        maxLength={MAX_TEXT}
        value={gap.text}
        invalid={gap.wrong}
        aria-describedby={gap.wrong ? problemId(GAP_ID) : undefined}
        onChange={(event) => gap.change(event.target.value)}
        className={styles.setting}
      />
      {/* Under both fields: next to one of them, a sentence would push the other away. */}
      {wrong && <p id={problemId(SHIPMENTS_ID)} className={styles.problem}>{t.problems.shipments(draft.shipments.trim())}</p>}
      {gap.wrong && <p id={problemId(GAP_ID)} className={styles.problem} role="alert">{t.problems.gap(gap.text.trim(), `${gap.kept} ${words.units[settingsUnit]}`)}</p>}
      {shipments > 1 && items > 0 && <p className={styles.several}>{t.several(words.shipments(shipments), words.items(shipments * items))}</p>}
    </div>
  );
};
