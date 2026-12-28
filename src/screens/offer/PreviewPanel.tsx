import { GroupDrawing } from '../../drawing/GroupDrawing.tsx';
import { type Contents, groupScale } from '../../drawing/groupDrawing.ts';
import { useTexts } from '../../i18n/language.tsx';
import type { Offer } from '../../links/offerLink.ts';
import { describeChoice, drawingNote } from '../../offer/offerTexts.ts';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { offerScreenTexts } from './offerScreenTexts.ts';
import styles from './PreviewPanel.module.css';

const FRAME = { width: 216, height: 114, caption: 22 };

/** The choices as the client will read them, in the language of the offer. */
export const PreviewPanel = ({ offer, contents }: { offer: Offer; contents: readonly Contents[] }) => {
  const t = useTexts(offerScreenTexts);
  const scale = Math.min(...offer.choices.map((choice, i) => groupScale(choice, contents[i] ?? [], FRAME)));
  return (
    <Panel title={t.preview}>
      {offer.choices.length === 0 && <p className={styles.empty}>{t.previewEmpty}</p>}
      <ul className={styles.list} lang={offer.language}>
        {offer.choices.map((choice, i) => {
          const says = describeChoice(offer, choice);
          return (
            <li key={i}>
              <GroupDrawing className={styles.drawing} size={choice} contents={contents[i] ?? []} {...FRAME} maxScale={scale} line={1.3} note={drawingNote(offer, contents[i] ?? [])} />
              <div className={styles.facts}>
                <Mark as="p" max={34} min={20}>{says.mark}</Mark>
                {says.name && <span className={styles.name}>{says.name}</span>}
                <span>{says.summary}</span>
                <span><strong>{says.total}</strong> {says.forBoxes}</span>
                {says.needed > 1 && says.perBox && <span className={styles.name}>{says.perBox}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};
