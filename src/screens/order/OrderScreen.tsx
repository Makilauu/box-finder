import { useDeferredValue, useMemo } from 'react';
import { hasForm, useOffers } from '../../app/offerState.ts';
import { Page } from '../../app/Page.tsx';
import { setDraft, showExample, updateSettings, useApp } from '../../app/state.ts';
import { boxesInUse } from '../../domain/boxes.ts';
import { isBlank, positionsOf, readyProducts, totalsOf } from '../../domain/order.ts';
import { isConverted, keepNumbers } from '../../domain/orderEdit.ts';
import { type LengthUnit, UNITS } from '../../domain/types.ts';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { common, nameOf } from '../../i18n/common.ts';
import { useTexts } from '../../i18n/language.tsx';
import { Button } from '../../ui/Button.tsx';
import { Select } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Notice } from '../../ui/Notice.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { useWide } from '../../ui/useMedia.ts';
import { FIND_ID, NOTHING_ID, problemId } from './ids.ts';
import { OrderRow } from './OrderRow.tsx';
import rowStyles from './OrderRow.module.css';
import styles from './OrderScreen.module.css';
import { orderTexts } from './orderTexts.ts';
import { PileDrawing } from './PileDrawing.tsx';
import { Shipping, useGap } from './Shipping.tsx';
import { Stamp } from './Stamp.tsx';
import { useOrderForm } from './useOrderForm.ts';

/** Beyond this many products, the description of the drawing no longer names them: the list next to it does. */
const NAMED = 12;

/** The first screen: what has to be packed. */
export const OrderScreen = () => {
  const t = useTexts(orderTexts);
  const words = useTexts(common);
  const wide = useWide();
  const draft = useApp((state) => state.draft);
  const unit = useApp((state) => state.settings.unit);
  const searching = useApp((state) => state.searching);
  const failed = useApp((state) => state.failed);
  const boxes = useApp((state) => state.boxes);
  const orderId = useApp((state) => state.orderId);
  const isAside = useOffers(({ aside }) => aside?.orderId === orderId);
  // An offer was written for this order: even emptied, it is still the order of that client.
  const isOffered = useOffers(hasForm);
  const gap = useGap();
  const form = useOrderForm();

  const ready = useMemo(() => readyProducts(draft), [draft]);
  // The drawing may come a moment later: the letters typed come first.
  const drawn = useDeferredValue(ready);
  const { products, items, litres } = totalsOf(ready);
  const positions = positionsOf(draft.lines);
  const empty = draft.lines.every(isBlank);
  const wrong = (field: string) => form.problems.some((problem) => problem.field === field);
  const looking = t.looking(boxesInUse(boxes).length);
  const names = ready.length > NAMED ? [] : ready.map(({ name, position, quantity }) => `${quantity} × ${nameOf(name, position, words)}`);

  return (
    <Page title={words.nav.order} className={styles.page}>
      {isAside && <Notice action={<Button onClick={form.takeBack}>{t.takeBack}</Button>}>{t.aside}</Notice>}
      <div className={styles.screen}>
        <div className={styles.title}>
          <Mark max={200}>{items > 0 || isOffered ? words.items(items) : t.newOrder}</Mark>
          <p>{items > 0 ? t.summary(words.products(products), litres) : t.invite}</p>
        </div>
        <PileDrawing products={drawn} label={t.drawing(words.items(items), names.join(', '))} className={styles.pile} />
        <form className={styles.form} noValidate onSubmit={form.search}>
          <Panel
            title={t.title}
            actions={(
              <>
                {/* On an empty order there is nothing to clear, but the example may help. */}
                <Button look="plain" onClick={empty && !isOffered ? showExample : form.startOver}>{empty && !isOffered ? t.showExample : draft.isExample ? t.clearExample : t.newOrder}</Button>
                <Select inline label={t.sizesIn} className={styles.unit} value={unit} onChange={(event) => updateSettings({ unit: event.target.value as LengthUnit })}>
                  {UNITS.map((name) => <option key={name} value={name}>{t.units[name]}</option>)}
                </Select>
              </>
            )}
            footer={(
              <>
                {wide && <Button onClick={form.addProduct}>{t.add}</Button>}
                <Shipping wrong={wrong('shipments')} items={items} gap={gap} />
              </>
            )}
          >
            <div role="status">
              {!draft.isExample && isConverted(draft) && (
                <p className={styles.converted}>
                  {t.converted[unit]}
                  <Button
                    look="plain"
                    onClick={() => {
                      setDraft(keepNumbers(draft));
                      gap.keepNumber();
                    }}
                  >
                    {t.keepNumbers}
                  </Button>
                </p>
              )}
            </div>
            {wide && (
              <div className={rowStyles.columns} aria-hidden="true">
                {[t.product, words.length, words.width, words.height, t.items, t.upright].map((word) => <span key={word}>{word}</span>)}
              </div>
            )}
            <ul>
              {draft.lines.map((line, i) => (
                <OrderRow
                  key={line.id}
                  line={line}
                  position={positions[i]}
                  numbered={ready.length >= NUMBERED_FROM}
                  unit={unit}
                  wrong={form.problems.filter((problem) => problem.line === line.id).map(({ field }) => field).join(' ')}
                  open={wide || line.id === form.open}
                  onOpen={form.openProduct}
                  onRemove={form.removeProduct}
                />
              ))}
            </ul>
            {wrong('lines') && <p id={problemId(NOTHING_ID)} className={rowStyles.problem} role="alert">{t.problems.nothing}</p>}
          </Panel>
          <div className={styles.bar}>
            {failed && <p className={styles.failed} role="alert">{words.stopped}</p>}
            {searching && <Button onClick={form.stop}>{t.stop}</Button>}
            {!searching && !wide && <Button onClick={form.addProduct}>{t.add}</Button>}
            <Button id={FIND_ID} type="submit" look="solid" size="big">{searching ? looking : t.find}</Button>
            <p className="unseen" role="status">{searching && looking}</p>
          </div>
        </form>
        <Stamp className={styles.stamp} />
      </div>
    </Page>
  );
};
