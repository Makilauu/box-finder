import { useState } from 'react';
import { common } from '../../i18n/common.ts';
import { formatMark, formatNumber, today } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { addressOf } from '../../links/envelope.ts';
import type { Offer, OfferChoice } from '../../links/offerLink.ts';
import { MOST_BOXES } from '../../links/replyLink.ts';
import { formatPrice, total } from '../../offer/money.ts';
import { mailto, writeAnswer } from '../../offer/reply.ts';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { copyText } from '../../ui/copy.ts';
import { Mark } from '../../ui/Mark.tsx';
import { Stepper } from '../../ui/Stepper.tsx';
import styles from './AnswerBar.module.css';
import { clientTexts } from './clientTexts.ts';

interface Props {
  offer: Offer;
  /** null as long as nothing is chosen. */
  choice: OfferChoice | null;
  /** Boxes it takes to pack everything, and boxes the client asks for. */
  needed: number;
  boxes: number;
  onBoxes: (boxes: number) => void;
}

/** Always at the bottom of the window: choosing is not answering, and the client must see what is left to do. */
export const AnswerBar = ({ offer, choice, needed, boxes, onBoxes }: Props) => {
  const t = useTexts(clientTexts);
  const words = useTexts(common);
  const language = useLanguage();
  /** What was done, and with which answer: another number of boxes, and nothing has been sent any more. */
  const [done, setDone] = useState<{ what: 'copied' | 'copyFailed' | 'mailed'; body: string } | null>(null);

  if (!choice) {
    return <section className={styles.bar} aria-label={t.answer} data-screen-only><p className={styles.wait}>{t.nothingChosen(offer.choices.length)}</p></section>;
  }
  const answer = writeAnswer(offer, choice, boxes, today(), language, addressOf);
  const count = formatNumber(needed, language, 0);
  const { body } = answer;
  const now = done?.body === body ? done.what : null;
  const copy = async () => setDone({ what: (await copyText(body)) ? 'copied' : 'copyFailed', body });
  const sum = choice.price === null ? '' : `, ${formatPrice(total(choice.price, boxes), offer.currency, language)}`;

  return (
    <section className={styles.bar} aria-label={t.answer} data-screen-only>
      <div className={styles.text}>
        <h2>{t.answer}</h2>
        <p aria-live="polite">{answer.sentence}</p>
      </div>
      <div className={styles.count}>
        <Mark as="span" className={styles.which} max={26} min={15}>{formatMark(choice, offer.unit, language)}</Mark>
        <Stepper value={boxes} onChange={onBoxes} max={MOST_BOXES} label={t.number} less={t.less} more={t.more} />
        <span className={boxes < needed ? styles.warning : undefined}>{boxes < needed ? t.needed(count) : t.enough(words.boxes(needed), needed === 1)}</span>
      </div>
      <div className={styles.buttons}>
        {offer.email && (
          <ButtonLink look="solid" className={styles.send} href={mailto(offer.email, answer)} onClick={() => setDone({ what: 'mailed', body })}>
            <span>{t.send}<span className={styles.sum}>{sum}</span></span>
          </ButtonLink>
        )}
        <Button look={offer.email ? 'hollow' : 'solid'} onClick={copy}>{now === 'copied' ? words.copied : t.copy}</Button>
      </div>
      <p className={styles.help} role="status">
        {now ? <>{t.next[now]} <strong>{offer.email || t.sender}</strong></> : offer.email ? t.before : t.onlyCopy}
      </p>
      {now === 'copyFailed' && <textarea readOnly rows={6} value={body} aria-label={t.answer} onFocus={(event) => event.target.select()} />}
    </section>
  );
};
