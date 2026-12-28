import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { planOf, usePlans } from '../../app/usePlans.ts';
import type { Language } from '../../domain/types.ts';
import { GroupDrawing } from '../../drawing/GroupDrawing.tsx';
import { type Contents, groupHeight, groupScale } from '../../drawing/groupDrawing.ts';
import { common, nameOf } from '../../i18n/common.ts';
import { formatDay, formatNumber, formatSize, lowerFirst, today } from '../../i18n/format.ts';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { Swatch } from '../../drawing/Swatch.tsx';
import { useLanguage } from '../../i18n/language.tsx';
import type { Offer, OfferChoice } from '../../links/offerLink.ts';
import { boxesNeeded, describeChoice, drawingNote, offerTexts, smallPrint } from '../../offer/offerTexts.ts';
import { Button } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Notice } from '../../ui/Notice.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { useWide } from '../../ui/useMedia.ts';
import { PackingView } from '../packing/PackingView.tsx';
import { AnswerBar } from './AnswerBar.tsx';
import { ClientFrame } from './ClientFrame.tsx';
import styles from './ClientPage.module.css';
import { clientTexts } from './clientTexts.ts';
import { useDrawingFrame } from './useDrawingFrame.ts';

/** What the client opens: the boxes that suit, their prices, and an answer to send. */
export const ClientPage = ({ offer }: { offer: Offer }) => {
  const [language, setLanguage] = useState<Language>(offer.language);
  const [chosen, setChosen] = useState<number | null>(null);
  /** Boxes asked for of each choice, once the client has changed the number. */
  const [asked, setAsked] = useState<Record<number, number>>({});
  const [packing, setPacking] = usePackingInHistory(offer.choices.length);
  const group = useId();
  const seen = useRef<number | null>(null);
  useEffect(() => {
    // Back from the steps, one finds again the box one was looking at.
    if (packing === null && seen.current !== null) document.getElementById(`${group}${seen.current}`)?.focus();
    seen.current = packing;
  }, [packing, group]);
  const t = { ...offerTexts[language], ...clientTexts[language] };
  const drawingFrame = useDrawingFrame();
  const plans = usePlans(offer.order, offer.choices, offer.margin);
  const expired = offer.validUntil !== '' && today() > offer.validUntil;
  const needed = chosen === null ? 0 : boxesNeeded(offer, offer.choices[chosen]);

  // The offer holds a promise: a drawing that disagrees with it is not shown.
  const drawings = useMemo(
    () => plans.map((maybe, i): Contents | null | undefined => {
      const plan = planOf(maybe);
      return maybe === undefined ? undefined : plan?.boxes === offer.choices[i].boxes ? plan.contents : null;
    }),
    [plans, offer],
  );
  const scale = Math.min(...offer.choices.map((choice, i) => groupScale(choice, drawings[i] ?? [], drawingFrame)));
  // All as tall as the tallest one, and no more: beside a text, the room left above a drawing looks like a mistake.
  const height = Math.max(...offer.choices.map((choice, i) => groupHeight(choice, drawings[i] ?? [], scale, drawingFrame.caption)));

  const about = [
    t.offer(offer.reference, offer.client),
    offer.validUntil && lowerFirst(t.validUntil(formatDay(offer.validUntil, language))),
  ].filter(Boolean).join(', ');
  const title = [offer.company, t.offer(offer.reference, '')].filter(Boolean).join(', ');
  const frame = { language, onLanguage: setLanguage, title, sender: offer.company || 'Box Finder' };

  if (packing !== null) {
    const choice = offer.choices[packing];
    return (
      // Without the reference and the date: on a phone, their lines would push the instructions of the step out of sight.
      <ClientFrame {...frame}>
        <div className={styles.back}><Button onClick={() => setPacking(null)}>{t.back}</Button></div>
        <PackingView order={offer.order} size={choice} boxName={choice.name} unit={offer.unit} margin={offer.margin} />
      </ClientFrame>
    );
  }

  return (
    <ClientFrame {...frame} about={about}>
      <main className={styles.main}>
        <div className={styles.intro}>
          <Mark max={180}>{t.title(offer.choices.length)}</Mark>
          <p className={styles.lead}>{t.intro(offer.choices.length)}</p>
          {offer.note && <p>{offer.note}</p>}
          {expired && <Notice>{`${t.expired(formatDay(offer.validUntil, language))} ${t.expiredHelp(offer.email)}`}</Notice>}
        </div>

        <fieldset className={styles.cards} data-count={offer.choices.length}>
          <legend className="unseen">{t.title(offer.choices.length)}</legend>
          {offer.choices.map((choice, i) => (
            <Card
              key={i}
              offer={offer}
              choice={choice}
              group={group}
              chosen={chosen === i}
              onChoose={() => setChosen(i)}
              seeId={`${group}${i}`}
              onSeePacking={() => setPacking(i)}
              drawing={drawings[i]}
              scale={scale}
              frame={{ ...drawingFrame, height }}
              alone={offer.choices.length === 1}
              expired={expired}
            />
          ))}
        </fieldset>

        <Products offer={offer} />
        <p>{smallPrint(offer, language)}</p>
        <footer className={styles.foot}>
          <span>{t.writtenBy}</span>
          <a href="/" target="_top">{t.madeWith}</a>
        </footer>
      </main>
      {!expired && (
        <AnswerBar
          offer={offer}
          choice={chosen === null ? null : offer.choices[chosen]}
          needed={needed}
          boxes={(chosen === null ? null : asked[chosen]) ?? needed}
          onBoxes={(boxes) => chosen !== null && setAsked({ ...asked, [chosen]: boxes })}
        />
      )}
    </ClientFrame>
  );
};

interface CardProps {
  offer: Offer;
  choice: OfferChoice;
  group: string;
  chosen: boolean;
  onChoose: () => void;
  /** Id of the button that shows the steps. */
  seeId: string;
  onSeePacking: () => void;
  drawing: Contents | null | undefined;
  scale: number;
  frame: ReturnType<typeof useDrawingFrame>;
  alone: boolean;
  expired: boolean;
}

const Card = ({ offer, choice, group, chosen, onChoose, seeId, onSeePacking, drawing, scale, frame, alone, expired }: CardProps) => {
  const language = useLanguage();
  const t = clientTexts[language];
  const choose = alone ? t.agree : t.choose;
  const says = describeChoice(offer, choice, language);
  const box = says.name ? `${says.mark} (${says.name})` : says.mark;
  return (
    <article className={styles.card} data-chosen={chosen || undefined}>
      <GroupDrawing className={styles.drawing} size={choice} contents={drawing ?? []} {...frame} maxScale={scale} line={1.7} note={drawingNote(offer, drawing ?? [], language)} />
      <div className={styles.facts}>
        <Mark as="h2" max={66} min={30}>{says.mark}</Mark>
        {says.name && <p className={styles.name}>{says.name}</p>}
        <p className={styles.summary}>{says.summary}</p>
        <p className={styles.price}>
          <strong>{says.total}</strong> {says.forBoxes}
          {says.perBox && <span>{says.perBox}</span>}
        </p>
        {drawing === null ? <p className={styles.small}>{t.noDrawing}</p> : (
          <Button look="plain" id={seeId} className={styles.see} aria-label={`${t.seePacking}, ${box}`} onClick={onSeePacking}>{t.seePacking}</Button>
        )}
      </div>
      <label className={styles.choose}>
        <input type="radio" className="unseen" name={group} checked={chosen} disabled={expired} onChange={onChoose} aria-label={`${choose}, ${box}`} />
        <span aria-hidden="true">{chosen ? t.chosen : choose}</span>
      </label>
    </article>
  );
};

const Products = ({ offer }: { offer: Offer }) => {
  const language = useLanguage();
  const t = offerTexts[language];
  const words = common[language];
  // Folded on phones, where the boxes come first.
  const wide = useWide();
  return (
    <Panel className={styles.products}>
      <details open={wide}>
        <summary>{t.products}</summary>
        <ul>
          {offer.order.products.map((product, i) => (
            <li key={i}>
              <Swatch product={i} numbered={offer.order.products.length >= NUMBERED_FROM} />
              <span><strong>{`${formatNumber(product.quantity, language, 0)} ×`}</strong> {nameOf(product.name, i, words)}, <span className={styles.size}>{formatSize(product, offer.unit, language)}</span></span>
            </li>
          ))}
        </ul>
        {offer.order.shipments > 1 && <p>{t.shipments(formatNumber(offer.order.shipments, language, 0))}</p>}
      </details>
    </Panel>
  );
};

/** Which box is being looked at step by step. Kept in the history, so that the Back button returns to the offer. */
const usePackingInHistory = (choices: number): [number | null, (choice: number | null) => void] => {
  const read = (): number | null => {
    const packing = (window.history.state as { packing?: unknown } | null)?.packing;
    return typeof packing === 'number' && packing >= 0 && packing < choices ? packing : null;
  };
  const [packing, setPacking] = useState(read);
  useEffect(() => {
    const listener = () => setPacking(read());
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  });
  return [packing, (choice) => {
    if (choice === null) window.history.back();
    else {
      window.history.pushState({ packing: choice }, '');
      setPacking(choice);
      window.scrollTo(0, 0);
    }
  }];
};
