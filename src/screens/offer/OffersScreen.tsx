import { useState } from 'react';
import { offerStore, removeOffer, reopenOffer, useOffers } from '../../app/offerState.ts';
import { Page } from '../../app/Page.tsx';
import { go, href, screenOf } from '../../app/routes.ts';
import { withoutAccents } from '../../domain/text.ts';
import { common } from '../../i18n/common.ts';
import { formatDay, formatMark, today } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { addressOf } from '../../links/envelope.ts';
import { describeChoice } from '../../offer/offerTexts.ts';
import { differencesOf, isReplaced, type SavedOffer } from '../../offer/offers.ts';
import { Actions, useLightLook } from '../../ui/Actions.tsx';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { copyText } from '../../ui/copy.ts';
import { Field } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { notify } from '../../ui/toast.ts';
import styles from './OffersScreen.module.css';
import { offersTexts, sayDifference } from './offersTexts.ts';

/** From this many offers, there is a field to find one. */
const SEARCHABLE = 6;

const plain = (text: string): string => withoutAccents(text).toLowerCase();

/** The offers already sent. */
export const OffersScreen = () => {
  const t = useTexts(offersTexts);
  const words = useTexts(common);
  const offers = useOffers((state) => state.offers);
  const [wanted, setWanted] = useState('');
  /** Id of the offer whose link is in the clipboard: only the last one copied says so. */
  const [copied, setCopied] = useState('');
  /** Id of the offer being opened again. One at a time: a second one would take the first for the order to come back to. */
  const [opening, setOpening] = useState('');
  const found = offers.filter(({ offer }) => plain(`${offer.reference} ${offer.client} ${offer.choices.map((c) => c.name).join(' ')}`).includes(plain(wanted.trim())));

  const copy = async ({ id, link }: SavedOffer) => {
    const done = await copyText(addressOf(link));
    setCopied(done ? id : '');
    if (!done) notify(t.copyFailed);
  };
  const change = async (saved: SavedOffer) => {
    if (opening) return;
    setOpening(saved.id);
    const opened = await reopenOffer(saved);
    setOpening('');
    if (opened === 'failed') notify(words.stopped);
    if (!opened || opened === 'failed') return;
    const { missing, undo } = opened;
    const back = () => {
      undo();
      go('order');
    };
    notify([t.reopened, missing > 0 && t.missing(missing), offerStore.get().aside && t.aside].filter(Boolean).join(' '), { label: words.undo, run: back });
    if (screenOf(window.location.hash) === 'offers') go('offer');
  };

  return (
    <Page title={words.nav.offers} className={styles.screen}>
      <Mark>{t.title(offers.length)}</Mark>
      <p className={styles.lead}>{offers.length === 0 ? t.empty : t.lead}</p>
      {offers.length === 0 ? <ButtonLink look="solid" href={href('order')}>{t.toOrder}</ButtonLink> : (
        <>
          {offers.length >= SEARCHABLE && <Field inline label={t.find} type="search" value={wanted} onChange={(event) => setWanted(event.target.value)} />}
          {found.length === 0 && <p>{t.noneFound}</p>}
          <ul className={styles.list}>
            {found.map((saved) => (
              <li key={saved.id}>
                <OfferCard
                  saved={saved}
                  replaced={isReplaced(saved, offers)}
                  copied={copied === saved.id}
                  opening={opening === saved.id}
                  onCopy={() => void copy(saved)}
                  onChange={() => void change(saved)}
                />
              </li>
            ))}
          </ul>
          <p className={styles.small}>{t.onlyHere} <a href={href('boxes')}>{words.nav.boxes}</a>.</p>
        </>
      )}
    </Page>
  );
};

export default OffersScreen;

interface CardProps {
  saved: SavedOffer;
  /** Another version has left since. */
  replaced: boolean;
  copied: boolean;
  opening: boolean;
  onCopy: () => void;
  onChange: () => void;
}

const OfferCard = ({ saved, replaced, copied, opening, onCopy, onChange }: CardProps) => {
  const t = useTexts(offersTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const light = useLightLook();
  const { offer, reply } = saved;
  // Compared again each time: a kept answer that does not match the offer must never look like one that does.
  const differences = reply ? differencesOf(reply, offer) : [];
  const reference = offer.reference || t.noReference;
  const address = addressOf(saved.link);
  const ended = offer.validUntil !== '' && offer.validUntil < today();
  return (
    <Panel
      title={offer.client || t.noClient}
      actions={<span className={styles.reference}>{reference}</span>}
      footer={(
        <Actions className={styles.actions}>
          <ButtonLink look={light} href={address} target="_blank" rel="noopener" aria-label={t.named(t.see, reference)}>{t.see}</ButtonLink>
          <Button look={light} aria-label={t.named(t.copy, reference)} onClick={onCopy}>{copied ? words.copied : t.copy}</Button>
          <Button look={light} aria-label={t.named(t.change, reference)} onClick={onChange}>{opening ? words.oneMoment : t.change}</Button>
          <Button look={light} aria-label={t.named(t.remove, reference)} onClick={() => notify(t.removed(reference), { label: words.undo, run: removeOffer(saved.id) })}>{t.remove}</Button>
        </Actions>
      )}
    >
      <div className={styles.body}>
        <p>{t.sentOn(formatDay(offer.date, language))}{offer.validUntil && `, ${(ended ? t.ended : t.until)(formatDay(offer.validUntil, language))}`}.</p>
        {replaced && <p><strong>{t.reply.replaced}</strong></p>}
        <ul className={styles.choices}>
          {offer.choices.map((choice, i) => {
            const says = describeChoice(offer, choice, language);
            return (
              <li key={i}>
                <strong>{says.mark}</strong>{says.name && <span>{says.name}</span>}<span>{says.summary}</span><span className={styles.total}>{says.total}</span>
              </li>
            );
          })}
        </ul>
        {reply && (
          <div className={styles.reply}>
            <p><strong>{t.answered(formatDay(reply.date, language))}</strong> {t.asked(words.boxes(reply.boxes), `${formatMark(reply, reply.unit, language)}${reply.name ? ` (${reply.name})` : ''}`)}.</p>
            {differences.length > 0 && <p><strong>{t.reply.careful}</strong> {differences.map((difference) => sayDifference(difference, reply, language)).join(' ')}</p>}
          </div>
        )}
      </div>
    </Panel>
  );
};
