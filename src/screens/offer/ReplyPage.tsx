import { useEffect, useState } from 'react';
import { attachReply, offerStore, useOffers } from '../../app/offerState.ts';
import { useCanSave } from '../../app/saving.ts';
import { loadSettings } from '../../domain/settings.ts';
import type { Language } from '../../domain/types.ts';
import { BoxDrawing } from '../../drawing/BoxDrawing.tsx';
import { common } from '../../i18n/common.ts';
import { formatDay, formatMark } from '../../i18n/format.ts';
import { type Reply, replyLink } from '../../links/replyLink.ts';
import { formatPrice, total } from '../../offer/money.ts';
import { offerTexts } from '../../offer/offerTexts.ts';
import { compareReply } from '../../offer/offers.ts';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Notice } from '../../ui/Notice.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { ClientFrame } from '../client/ClientFrame.tsx';
import { offersTexts, sayDifference } from './offersTexts.ts';
import styles from './ReplyPage.module.css';

const NO_ITEMS: [] = [];

/** The answer of a client, opened by the seller from the email: what was chosen, and whether it is what was offered. */
export const ReplyPage = ({ reply }: { reply: Reply }) => {
  const [language, setLanguage] = useState<Language>(() => loadSettings().language);
  // Compared once, when the page opens: keeping the answer changes the list it is compared with.
  const [comparison] = useState(() => compareReply(reply, offerStore.get().offers));
  // Kept by itself only when it is exactly what was offered and nothing else was answered before. Anyone can
  // write such a link: in all other cases the seller decides.
  const before = comparison.state === 'known' ? comparison.saved.reply : undefined;
  const sure = comparison.state === 'known' && comparison.differences.length === 0 && (!before || replyLink(before) === replyLink(reply));
  const id = comparison.state === 'known' ? comparison.saved.id : '';
  const kept = useOffers(({ offers }) => {
    const answer = offers.find((saved) => saved.id === id)?.reply;
    return answer !== undefined && replyLink(answer) === replyLink(reply);
  });
  const canSave = useCanSave();
  useEffect(() => {
    if (sure) attachReply(id, reply);
  }, [sure, id, reply]);

  const t = offersTexts[language].reply;
  const words = common[language];
  const mark = formatMark(reply, reply.unit, language);

  return (
    <ClientFrame language={language} onLanguage={setLanguage} title={`${t.title} | Box Finder`} sender="Box Finder">
      <main className={styles.main}>
        <div className={styles.text}>
          <Mark>{mark}</Mark>
          <p className={styles.lead}>{t.from(reply.client)}</p>
          {comparison.state === 'unknown' && <Notice>{t.unknown}</Notice>}
          {comparison.state === 'known' && (
            <Notice
              action={!kept && <Button onClick={() => attachReply(id, reply)}>{t.keep}</Button>}
            >
              {comparison.differences.length > 0
                ? `${t.careful} ${comparison.differences.map((difference) => sayDifference(difference, reply, language)).join(' ')}`
                : before && !sure ? t.another : t.same(formatDay(comparison.saved.offer.date, language))}
              {before && !sure && !kept && comparison.differences.length > 0 && ` ${t.replaces}`}
              {kept && ` ${canSave ? t.kept : words.notSaved}`}
            </Notice>
          )}
          <Panel title={words.boxes(reply.boxes)}>
            <dl className={styles.facts}>
              {reply.name && <><dt>{words.nav.box}</dt><dd>{reply.name}</dd></>}
              {reply.price !== null && <><dt>{t.total}</dt><dd>{formatPrice(total(reply.price, reply.boxes), reply.currency, language)} {offerTexts[language].withVat[reply.vat]}</dd></>}
              {reply.reference && <><dt>{t.reference}</dt><dd>{reply.reference}</dd></>}
              {reply.date && <><dt>{t.day}</dt><dd>{formatDay(reply.date, language)}</dd></>}
            </dl>
          </Panel>
          <ButtonLink look="solid" href="/#offers">{t.open}</ButtonLink>
        </div>
        <BoxDrawing className={styles.drawing} size={reply} items={NO_ITEMS} width={560} height={520} />
      </main>
    </ClientFrame>
  );
};
