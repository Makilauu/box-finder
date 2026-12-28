import { useMemo, useState } from 'react';
import { Freshness } from '../../app/Freshness.tsx';
import { NoAnswer } from '../../app/NoAnswer.tsx';
import { Page } from '../../app/Page.tsx';
import { href } from '../../app/routes.ts';
import { useApp } from '../../app/state.ts';
import { planOf, usePlan } from '../../app/usePlans.ts';
import type { PackingPlan, Search } from '../../domain/types.ts';
import { BoxDrawing } from '../../drawing/BoxDrawing.tsx';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { Swatch } from '../../drawing/Swatch.tsx';
import { common, nameOf } from '../../i18n/common.ts';
import { formatDay, formatMark, formatNumber, formatSize, lowerFirst, today } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { addressOf } from '../../links/envelope.ts';
import { packingLink } from '../../links/packingLink.ts';
import { type BoxGroup, groupsOf, piecesByStep } from '../../packing/groups.ts';
import { countIn, waysToLie } from '../../steps/stepFacts.ts';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Field, Select } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Notice } from '../../ui/Notice.tsx';
import { QrCode } from '../../ui/QrCode.tsx';
import { StepsFailed } from '../../ui/StepsFailed.tsx';
import styles from './LabelScreen.module.css';
import { labelTexts } from './labelTexts.ts';

/** What to stick on the box: its content, how each product lies, and a code that opens the steps. A5, black and white. */
export const LabelScreen = () => {
  const t = useTexts(labelTexts);
  const words = useTexts(common);
  const search = useApp((state) => state.search);
  const chosen = useApp((state) => state.chosen);
  const result = search?.results[chosen];
  const maybe = usePlan(search?.order ?? null, result?.size ?? null, search?.margin ?? 0);
  const plan = planOf(maybe);
  if (!search || !result) return <NoAnswer title={t.title} text={t.none} />;
  if (plan) return <Labels search={search} plan={plan} chosen={chosen} />;
  return (
    <Page title={t.title} className={styles.waiting}>
      <Mark max={150}>{maybe === undefined ? words.oneMoment : t.title}</Mark>
      {maybe !== undefined && <StepsFailed />}
    </Page>
  );
};

export default LabelScreen;

const Labels = ({ search, plan, chosen }: { search: Search; plan: PackingPlan; chosen: number }) => {
  const t = useTexts(labelTexts);
  const words = useTexts(common);
  const [group, setGroup] = useState(0);
  const [reference, setReference] = useState('');
  const labels = useMemo(() => groupsOf(plan.contents), [plan]);
  const shown = labels[group];
  const copies = shown.packed.repeat * search.order.shipments;

  return (
    <Page title={t.title} className={styles.screen}>
      <div className={styles.controls}>
        <Freshness />
        <Mark max={150}>{t.title}</Mark>
        <p className={styles.lead}>{t.lead}</p>
        {labels.length > 1 && (
          <Select label={t.which} value={group} onChange={(event) => setGroup(Number(event.target.value))}>
            {labels.map(({ from, to }, i) => <option key={from} value={i}>{from === to ? t.one(from, plan.boxes) : t.many(from, to, plan.boxes)}</option>)}
          </Select>
        )}
        <Field label={t.reference} value={reference} maxLength={40} onChange={(event) => setReference(event.target.value)} />
        {copies > 1 && <Notice>{t.copies(words.boxes(copies))}</Notice>}
        <div className={styles.buttons}>
          <Button look="solid" size="big" onClick={() => window.print()}>{t.print}</Button>
          <ButtonLink href={href('packing')}>{t.back}</ButtonLink>
        </div>
        <p className={styles.small}>{t.paper}</p>
      </div>
      <Sheet search={search} chosen={chosen} plan={plan} label={shown} reference={reference.trim()} />
    </Page>
  );
};

interface SheetProps {
  search: Search;
  chosen: number;
  plan: PackingPlan;
  label: BoxGroup;
  reference: string;
}

const Sheet = ({ search, chosen, plan, label: { packed, from, to }, reference }: SheetProps) => {
  const t = useTexts(labelTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const { box, size } = search.results[chosen];
  const { order, margin } = search;
  const numbered = order.products.length >= NUMBERED_FROM;
  const groups = useMemo(() => (numbered ? piecesByStep(packed) : undefined), [numbered, packed]);
  const address = addressOf(packingLink({ language, unit, boxName: box.name, size, margin, order }));
  const lies = (product: number): string =>
    waysToLie(order.products, packed, product).map(({ posture }, i) => (i === 0 ? words.posture[posture ?? 'any'] : lowerFirst(words.posture[posture ?? 'any']))).join(', ');
  return (
    <article className={styles.sheet} aria-label={t.title}>
      <Mark as="p" max={150} min={30}>{formatMark(size, unit, language)}</Mark>
      <div className={styles.line}><strong>{from === to ? t.one(from, plan.boxes) : t.many(from, to, plan.boxes)}</strong><strong>{words.items(packed.count)}</strong></div>
      <div className={styles.middle}>
        {packed.items.length === 0 ? <p className={styles.note}>{words.tooManyItems}</p>
          : <BoxDrawing className={styles.drawing} size={size} items={packed.items} width={420} height={420} mono line={2.4} numbered={groups} />}
        <div className={styles.code}>
          <QrCode value={address} label={t.scan} size={220} color="#000" />
        </div>
      </div>
      <table className={styles.table}>
        <thead><tr><th scope="col">{t.product}</th><th scope="col">{t.items}</th><th scope="col">{t.how}</th></tr></thead>
        <tbody>
          {order.products.map((product, i) => {
            const count = countIn(packed, i);
            return count === 0 ? null : (
              <tr key={i}>
                <th scope="row"><span className={styles.product}><Swatch product={i} width={28} height={20} mono numbered={numbered} /><span>{nameOf(product.name, i, words)}, <small>{formatSize(product, unit, language)}</small></span></span></th>
                <td>{formatNumber(count, language, 0)}</td>
                <td>{lies(i)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={styles.foot}><span>{[box.name.trim(), reference].filter(Boolean).join(', ')}</span><span className={styles.day}>{formatDay(today(), language)}</span></div>
    </article>
  );
};
