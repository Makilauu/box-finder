import { useEffect } from 'react';
import { Freshness } from '../../app/Freshness.tsx';
import { NoAnswer } from '../../app/NoAnswer.tsx';
import { Page } from '../../app/Page.tsx';
import { href } from '../../app/routes.ts';
import { askToOffer, chooseBox, keepBetterCount, useApp } from '../../app/state.ts';
import { planOf, usePlan } from '../../app/usePlans.ts';
import { boxesInUse } from '../../domain/boxes.ts';
import type { Search } from '../../domain/types.ts';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { common } from '../../i18n/common.ts';
import { formatFill, formatMark } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { BoxView } from '../../scene3d/BoxView.tsx';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import styles from './BoxScreen.module.css';
import { boxTexts } from './boxTexts.ts';
import { ContentPanel } from './ContentPanel.tsx';
import { NoBoxFits } from './NoBoxFits.tsx';
import { OtherBoxes, roomTaken } from './OtherBoxes.tsx';
import { useGroup } from './useGroup.ts';

/** The answer: which box, how full, what goes in it, and the other boxes that work. */
export const BoxScreen = () => {
  const t = useTexts(boxTexts);
  const search = useApp((state) => state.search);
  const hasBoxes = useApp((state) => boxesInUse(state.boxes).length > 0);
  if (search && search.results.length > 0) return <Result search={search} />;
  if (search && !hasBoxes) return <NoAnswer {...t.noBoxes} screen="boxes" notice={null} />;
  // Without a reason either, there was no box in use when one searched, and there is one now.
  return search && search.blockers.length > 0 ? <NoBoxFits search={search} /> : <NoAnswer {...t.nothing} />;
};

export default BoxScreen;

/** Below this share of room saved, another box is only another box. */
const WORTH_SAYING = 0.3;

const Result = ({ search }: { search: Search }) => {
  const t = useTexts(boxTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const chosen = useApp((state) => state.chosen);
  const result = search.results[chosen] ?? search.results[0];
  const { order, margin } = search;
  const maybe = usePlan(order, result.size, margin);
  const plan = planOf(maybe);
  const { group, setGroup, groups } = useGroup(plan, `${search.key} ${result.box.id}`);
  useEffect(() => {
    if (plan) keepBetterCount(search, result.box.id, plan);
  }, [plan, search, result.box.id]);

  const mark = formatMark(result.size, unit, language);
  const items = order.products.reduce((sum, { quantity }) => sum + quantity, 0);
  const fill = formatFill(result.fill, language);
  const sentence = order.shipments > 1
    ? t.shipped(result.boxes, words.boxes(result.boxes * order.shipments), fill)
    : items === 1 ? t.holdsOne(fill) : t.holds(result.boxes, words.items(items), fill);
  const packed = groups[group]?.packed;
  const leanest = search.results.reduce((a, b) => (roomTaken(b) < roomTaken(a) ? b : a));
  const saved = 1 - roomTaken(leanest) / roomTaken(result);

  return (
    <Page
      title={mark}
      className={styles.screen}
      actions={(
        <>
          <ButtonLink look="solid" href={href('offer')} onClick={() => askToOffer(result.box.id)}>{t.send}</ButtonLink>
          <ButtonLink href={href('label')}>{t.print}</ButtonLink>
        </>
      )}
    >
      <div className={styles.says}>
        <Freshness />
        <Mark>{mark}</Mark>
        <div className={styles.under}>
          <p className={styles.lead} role="status">{sentence}</p>
          {result.box.name.trim() && <p className={styles.reference}>{result.box.name}</p>}
        </div>
        {saved >= WORTH_SAYING && (
          <p className={styles.leaner}>
            {t.leaner(words.boxes(leanest.boxes * order.shipments), formatMark(leanest.size, unit, language), formatFill(saved, language))}{' '}
            <Button look="plain" onClick={() => chooseBox(search.results.indexOf(leanest))}>{t.seeLeaner}</Button>
          </p>
        )}
      </div>
      <BoxView className={styles.view} size={result.size} packed={packed} numbered={order.products.length >= NUMBERED_FROM} label={t.picture(words.items(packed?.count ?? 0))} />
      <ContentPanel className={styles.content} search={search} result={result} plan={maybe} groups={groups} group={group} onGroup={setGroup} />
      <OtherBoxes className={styles.others} search={search} chosen={chosen} onChoose={chooseBox} />
      <div className={styles.phone}>
        <ButtonLink href={href('label')} wide>{t.print}</ButtonLink>
      </div>
      <div className={styles.bar}>
        <ButtonLink href={href('offer')} onClick={() => askToOffer(result.box.id)}>{t.send}</ButtonLink>
        <ButtonLink look="solid" href={href('packing')}>{t.startPacking}</ButtonLink>
      </div>
    </Page>
  );
};
