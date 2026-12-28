import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Freshness } from '../../app/Freshness.tsx';
import { NoAnswer } from '../../app/NoAnswer.tsx';
import { changeForm, readyForm, useOffers } from '../../app/offerState.ts';
import { Page } from '../../app/Page.tsx';
import { href } from '../../app/routes.ts';
import { isOutOfDate, keepBetterCount, updateSettings, useApp } from '../../app/state.ts';
import { planOf, usePlans } from '../../app/usePlans.ts';
import type { Search } from '../../domain/types.ts';
import { today } from '../../i18n/format.ts';
import { useTexts } from '../../i18n/language.tsx';
import { buildOffer, offeredIn, type OfferForm } from '../../offer/form.ts';
import { otherWith } from '../../offer/offers.ts';
import { Button } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { StepsFailed } from '../../ui/StepsFailed.tsx';
import { ClientPanel } from './ClientPanel.tsx';
import styles from './OfferScreen.module.css';
import { offerScreenTexts } from './offerScreenTexts.ts';
import { PreviewPanel } from './PreviewPanel.tsx';
import { PricesPanel } from './PricesPanel.tsx';
import { SendPanel } from './SendPanel.tsx';

/** The seller chooses which boxes to offer, at what price, to whom, and how to send it. */
export const OfferScreen = () => {
  const t = useTexts(offerScreenTexts);
  const search = useApp((state) => state.search);
  const form = useOffers((state) => state.form);
  const sent = useOffers((state) => state.offers.length);
  useLayoutEffect(readyForm, [search]); // before the first drawing: the screen never shows empty

  if (!search || search.results.length === 0) {
    return <NoAnswer title={t.title(0)} text={t.none}>{sent > 0 && <a href={href('offers')}>{t.myOffers(sent)}</a>}</NoAnswer>;
  }
  // Still the form of the search before: the effect above changes it at once.
  return form?.searchKey === search.key ? <OfferOf search={search} form={form} /> : null;
};

/** Is a part of the page on the screen? */
const useInSight = (part: RefObject<HTMLElement | null>): boolean => {
  const [inSight, setInSight] = useState(false);
  useEffect(() => {
    if (!part.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setInSight(entry.isIntersecting));
    observer.observe(part.current);
    return () => observer.disconnect();
  }, [part]);
  return inSight;
};

const OfferOf = ({ search, form }: { search: Search; form: OfferForm }) => {
  const t = useTexts(offerScreenTexts);
  const settings = useApp((state) => state.settings);
  const outOfDate = useApp(isOutOfDate);
  const offers = useOffers((state) => state.offers);
  const { offer, problems } = useMemo(() => buildOffer(form, search, settings, today()), [form, search, settings]);
  const plans = usePlans(offer.order, offer.choices, offer.margin);
  useEffect(() => {
    const offered = offeredIn(form, search);
    plans.map(planOf).forEach((plan, i) => {
      if (plan && offered[i]) keepBetterCount(search, offered[i].box.id, plan);
    });
  }, [plans, search, form]);
  const contents = useMemo(() => plans.map((plan) => planOf(plan)?.contents ?? []), [plans]);
  // The detailed plan may save a box: the offer waits for it. If it cannot be worked out, the number of the search stays: never too low.
  const counting = plans.includes(undefined);
  const send = useRef<HTMLDivElement>(null);
  const sendInSight = useInSight(send);

  return (
    <Page title={t.title(offer.choices.length)} className={styles.screen}>
      <div className={styles.left}>
        <Mark max={200}>{t.title(offer.choices.length)}</Mark>
        <p className={styles.lead}>{t.lead(offer.choices.length)}</p>
        <Freshness stay />
        {plans.includes('failed') && <StepsFailed />}
        <PricesPanel search={search} form={form} settings={settings} onForm={changeForm} problems={problems} />
        <ClientPanel form={form} settings={settings} usedFor={otherWith(form.reference, form.client, offers)?.client} onForm={changeForm} onSettings={updateSettings} problems={problems} />
      </div>
      <div className={styles.right}>
        <PreviewPanel offer={offer} contents={contents} />
        <div ref={send}><SendPanel offer={offer} contents={contents} problems={problems} waiting={outOfDate ? 'outOfDate' : counting && 'counting'} /></div>
        <a className={styles.toOffers} href={href('offers')}>{t.myOffers(offers.length)}</a>
      </div>
      {!sendInSight && (
        <div className={styles.bar}>
          <Button look="solid" wide onClick={() => send.current?.scrollIntoView({ behavior: 'smooth' })}>{t.howToSend}</Button>
        </div>
      )}
    </Page>
  );
};

export default OfferScreen;
