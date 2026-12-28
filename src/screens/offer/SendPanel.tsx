import { useState, type ReactNode } from 'react';
import { keepOffer } from '../../app/offerState.ts';
import type { Contents } from '../../drawing/groupDrawing.ts';
import { common } from '../../i18n/common.ts';
import { useTexts } from '../../i18n/language.tsx';
import { addressOf } from '../../links/envelope.ts';
import { type Offer, offerLink } from '../../links/offerLink.ts';
import { emailTable } from '../../offer/emailTable.ts';
import type { FormProblem } from '../../offer/form.ts';
import { Actions, useLightLook } from '../../ui/Actions.tsx';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { copyRich, copyText } from '../../ui/copy.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { saveFile } from '../../ui/saveFile.ts';
import { offerScreenTexts } from './offerScreenTexts.ts';
import styles from './SendPanel.module.css';

interface Props {
  offer: Offer;
  contents: readonly Contents[];
  problems: readonly FormProblem[];
  /** The answer behind the offer is out of date, or its boxes are still being counted: nothing leaves. */
  waiting: false | 'outOfDate' | 'counting';
}

type Way = 'link' | 'table' | 'pdf' | 'share';
type Outcome = { state: 'done'; way: Way; kept: boolean; note?: string } | { state: 'copyFailed' } | { state: 'pdfFailed' } | { state: 'making' } | null;

/** The three ways out: a link, a table for an email, a PDF. Whatever the way, the offer is kept in My offers. */
export const SendPanel = ({ offer, contents, problems, waiting }: Props) => {
  const t = useTexts(offerScreenTexts);
  const words = useTexts(common);
  // What happened belongs to one offer: change a price, and nothing has been sent any more.
  const link = offerLink(offer);
  const [last, setLast] = useState<{ link: string; outcome: Outcome }>({ link, outcome: null });
  const outcome = last.link === link ? last.outcome : null;
  const setOutcome = (next: Outcome) => setLast({ link, outcome: next });
  const [showTable, setShowTable] = useState(false);

  const address = addressOf(link);
  const off = waiting !== false || problems.length > 0;
  const done = (way: Way, note?: string) => setOutcome({ state: 'done', way, kept: keepOffer(offer), note });
  const isDone = (way: Way) => outcome?.state === 'done' && outcome.way === way;
  const canShare = typeof navigator.share === 'function';
  const light = useLightLook();

  const copyLink = async () => ((await copyText(address)) ? done('link') : setOutcome({ state: 'copyFailed' }));
  const copyTable = async () => {
    const { html, text } = emailTable(offer, address);
    if (await copyRich(html, text)) done('table');
    else setOutcome({ state: 'copyFailed' });
  };
  const share = async () => {
    try {
      await navigator.share({ url: address });
      done('share');
    } catch {
      // Closed without choosing: nothing was sent.
    }
  };
  const makeFile = async () => {
    setOutcome({ state: 'making' });
    try {
      const { makePdf } = await import('../../offer/pdf.ts');
      const { file, name, complete } = await makePdf(offer, contents, address);
      saveFile(file, name);
      done('pdf', complete ? '' : t.lettersMissing);
    } catch {
      setOutcome({ state: 'pdfFailed' });
    }
  };

  const [problem] = problems;
  const wrong = problem && (problem.what === 'tooMany' ? t.problems.tooMany(problem.most) : t.problems[problem.what]);
  const why = waiting === 'counting' ? t.counting : waiting === false && wrong;
  const said = outcome?.state === 'done' ? [t.done[outcome.way], outcome.note, outcome.kept ? t.kept : t.notKept].filter(Boolean).join(' ') : outcome?.state === 'copyFailed' ? t.copyFailed : outcome?.state === 'pdfFailed' ? t.pdfFailed : '';

  return (
    <Panel title={t.send}>
      {why && <p className={styles.why} role="status">{why}</p>}
      <ul className={styles.ways}>
        <WayOut title={t.link.title} text={t.link.text}>
          <ButtonLink look={light} href={off ? undefined : address} aria-disabled={off || undefined} target="_blank" rel="noopener">{t.link.see}</ButtonLink>
          {canShare && <Button disabled={off} onClick={share}>{t.link.share}</Button>}
          <Button look="solid" disabled={off} onClick={copyLink}>{isDone('link') ? words.copied : t.link.copy}</Button>
        </WayOut>
        <WayOut title={t.table.title} text={t.table.text}>
          <Button look={light} disabled={off} onClick={() => setShowTable(true)}>{t.table.see}</Button>
          <Button disabled={off} onClick={copyTable}>{isDone('table') ? words.copied : t.table.copy}</Button>
        </WayOut>
        <WayOut title={t.pdf.title} text={t.pdf.text}>
          <Button disabled={off || outcome?.state === 'making'} onClick={makeFile}>{outcome?.state === 'making' ? words.oneMoment : t.pdf.copy}</Button>
        </WayOut>
      </ul>
      <p className={styles.said} role="status">{said}</p>
      {outcome?.state === 'copyFailed' && <textarea className={styles.address} readOnly rows={4} value={address} aria-label={t.link.title} onFocus={(event) => event.target.select()} />}
      {showTable && (
        <Dialog title={t.tableTitle} closeLabel={words.close} onClose={() => setShowTable(false)}>
          <TablePreview title={t.tableTitle} html={emailTable(offer, address).html} />
          <Button look="solid" onClick={copyTable}>{isDone('table') ? words.copied : t.table.copy}</Button>
        </Dialog>
      )}
    </Panel>
  );
};

const WayOut = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <li>
    <span className={styles.what}><strong>{title}</strong>{text}</span>
    <Actions className={styles.actions}>{children}</Actions>
  </li>
);

/** The table with its margins, in pixels: see emailTable(). */
const TABLE_WIDTH = 576;

/** Exactly what will be pasted, in a closed frame, untouched by the styles of the app. Made smaller where the screen is narrower than an email. */
const TablePreview = ({ title, html }: { title: string; html: string }) => {
  const [scale, setScale] = useState(1);
  const measure = (place: HTMLDivElement | null) => {
    if (place) setScale(Math.min(1, place.clientWidth / TABLE_WIDTH));
  };
  const full = `${100 / scale}%`;
  return (
    <div className={styles.preview} ref={measure}>
      <iframe title={title} sandbox="" srcDoc={html} style={{ width: full, height: full, transform: `scale(${scale})` }} />
    </div>
  );
};
