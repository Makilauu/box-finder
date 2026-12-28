import { useRef, useState, type FormEvent } from 'react';
import { useApp } from '../../app/state.ts';
import { sizeOf } from '../../domain/boxes.ts';
import { newId } from '../../domain/id.ts';
import { isSide, parseLength, splitSizes } from '../../domain/measure.ts';
import { plainText } from '../../domain/text.ts';
import { type Box, type LengthUnit, type Side, SIDES, type Size } from '../../domain/types.ts';
import { SizedBox } from '../../drawing/SizedBox.tsx';
import { common } from '../../i18n/common.ts';
import { formatLength, formatLitres, formatSize, litres } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { readPrice, typedPrice } from '../../offer/money.ts';
import { fromUnits, toUnits } from '../../packing/units.ts';
import { Button } from '../../ui/Button.tsx';
import { Field } from '../../ui/Field.tsx';
import { Panel } from '../../ui/Panel.tsx';
import styles from './BoxForm.module.css';
import { boxesTexts } from './boxesTexts.ts';

interface Props {
  /** null for a new box. */
  box: Box | null;
  /** Sizes to start a new box from. */
  suggestion: Size | null;
  title: string;
  onSave: (box: Box) => void;
  onRemove?: () => void;
  onCancel?: () => void;
}

/** What the drawing shows while a size is still missing: round sizes, in every unit. */
const usual = (unit: LengthUnit): Size => {
  const [length, width, height] = unit === 'in' ? [18, 12, 10] : [45, 30, 25];
  const named = unit === 'in' ? 'in' : 'cm';
  return { length: toUnits(length, named), width: toUnits(width, named), height: toUnits(height, named) };
};

/** The same form to add a box and to change one, with the box drawn as it is typed. */
export const BoxForm = ({ box, suggestion, title, onSave, onRemove, onCancel }: Props) => {
  const t = useTexts(boxesTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const currency = useApp((state) => state.settings.currency);
  // As they were when the form opened: an undo may change the box in the list meanwhile, and the fields do not follow.
  const [opened] = useState(box);
  const [start] = useState(() => (box ? sizeOf(box) : suggestion));
  const [sides, setSides] = useState(() => {
    const typed = (side: Side) => (start ? formatLength(start[side], unit, language) : '');
    return { length: typed('length'), width: typed('width'), height: typed('height') };
  });
  const [first] = useState(sides);
  const [name, setName] = useState(box?.name ?? '');
  const [price, setPrice] = useState(typedPrice(box?.price, currency, language));
  const [checked, setChecked] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // The fields round what they show: a side nobody touched keeps its value to the last decimal.
  const isUntouched = (side: Side) => start !== null && isSide(start[side]) && sides[side] === first[side];
  const valueOf = (side: Side) => (start && isUntouched(side) ? start[side] : parseLength(sides[side], unit));
  const read = { length: valueOf('length'), width: valueOf('width'), height: valueOf('height') };
  const complete = SIDES.every((side) => read[side] !== null);
  const shown = usual(unit);
  const size: Size = { length: read.length ?? shown.length, width: read.width ?? shown.width, height: read.height ?? shown.height };
  const typedPriceState = readPrice(price, currency);

  const save = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    const wrong = SIDES.find((side) => read[side] === null) ?? (typedPriceState.state === 'wrong' ? 'price' : null);
    if (wrong) {
      form.current?.querySelector<HTMLInputElement>(`[name="${wrong}"]`)?.focus();
      return;
    }
    const same = opened && SIDES.every(isUntouched);
    onSave({
      id: box && !box.isExample ? box.id : newId(),
      name: plainText(name, 80),
      dimensions: same ? opened.dimensions : { length: fromUnits(size.length, unit), width: fromUnits(size.width, unit), height: fromUnits(size.height, unit) },
      unit: same ? opened.unit : unit,
      visible: box?.visible ?? true,
      ...(typedPriceState.state === 'ok' ? { price: typedPriceState.price } : {}),
    });
    if (!box) {
      setSides({ length: '', width: '', height: '' });
      setName('');
      setPrice('');
      setChecked(false);
    }
  };

  return (
    <form ref={form} className={styles.form} onSubmit={save} noValidate>
      <h2 className={styles.title}>{title}</h2>
      <SizedBox
        className={styles.drawing}
        size={size}
        sides={[formatLength(size.length, unit, language), formatLength(size.width, unit, language), formatLength(size.height, unit, language)]}
        label={t.drawing(formatSize(size, unit, language))}
      />
      <Panel>
        <div className={styles.fields}>
          {SIDES.map((side) => (
            <Field
              key={side}
              name={side}
              label={words[side]}
              inputMode="decimal"
              value={sides[side]}
              error={checked && read[side] === null ? t.missing[side] : undefined}
              onChange={(event) => setSides({ ...sides, [side]: event.target.value })}
              onPaste={(event) => {
                const three = splitSizes(event.clipboardData.getData('text'), unit);
                if (!three) return;
                event.preventDefault();
                setSides({ length: three[0], width: three[1], height: three[2] });
              }}
            />
          ))}
          <Field className={styles.half} name="name" label={t.name} placeholder={t.optional} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          <Field
            name="price"
            label={t.price(currency)}
            inputMode="decimal"
            placeholder={t.optional}
            value={price}
            error={checked && typedPriceState.state === 'wrong' ? t.badPrice : undefined}
            onChange={(event) => setPrice(event.target.value)}
          />
        </div>
        <p className={styles.help}>{t.measure(words.unitsInText[unit])} {complete && <strong>{t.holds(formatLitres(litres(size), language))}</strong>}</p>
      </Panel>
      <Button type="submit" look="solid" size="big" wide>{box ? t.saveChanges : t.save}</Button>
      {(onRemove || onCancel) && (
        <div className={styles.others}>
          {onCancel && <Button onClick={onCancel}>{t.cancel}</Button>}
          {onRemove && <Button onClick={onRemove}>{t.remove}</Button>}
        </div>
      )}
    </form>
  );
};
