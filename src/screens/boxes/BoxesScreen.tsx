import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { countExamples, putBoxes, removeBox, suggestBox, useSuggestion } from '../../app/boxesState.ts';
import { Freshness } from '../../app/Freshness.tsx';
import { Page } from '../../app/Page.tsx';
import { useApp } from '../../app/state.ts';
import { sizeOf } from '../../domain/boxes.ts';
import type { Box } from '../../domain/types.ts';
import { common } from '../../i18n/common.ts';
import { formatLitres, formatMark, litres } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { notify } from '../../ui/toast.ts';
import { BackupPanel } from './BackupPanel.tsx';
import { BoxForm } from './BoxForm.tsx';
import { BoxList, editId } from './BoxList.tsx';
import styles from './BoxesScreen.module.css';
import { boxesTexts } from './boxesTexts.ts';
import { ImportDialog } from './ImportDialog.tsx';

/** The last message about boxes deleted, and what brings them back, the last one first. */
const deleted = { undos: [] as (() => void)[], takeAway: (): boolean => false };

/** The seller's boxes: which ones there are, their price, and which are proposed. */
export const BoxesScreen = () => {
  const t = useTexts(boxesTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const boxes = useApp((state) => state.boxes);
  const unit = useApp((state) => state.settings.unit);
  // One comes here from "no box fits" to add a box: the way back is the answer.
  const stuck = useApp(({ search }) => search?.results.length === 0);
  const suggestion = useSuggestion();
  const [editing, setEditing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const edited = boxes.find((box) => box.id === editing) ?? null;

  const volumes = useMemo(() => boxes.map((box) => litres(sizeOf(box))), [boxes]);
  const nameOfBox = (box: Box) => {
    const mark = formatMark(sizeOf(box), unit, language);
    return box.name.trim() ? `${mark} (${box.name.trim()})` : mark;
  };
  // The fields change, and the button that was pressed may be gone: each time, the focus goes where one goes on.
  const showForm = (id: string | null) => {
    flushSync(() => setEditing(id));
    form.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    form.current?.querySelector('input')?.focus({ preventScroll: true });
  };
  const leaveForm = (id?: string) => {
    flushSync(() => setEditing(null));
    (document.getElementById(editId(id ?? '')) ?? document.querySelector<HTMLElement>('h1'))?.focus();
  };
  const save = (box: Box) => {
    const examples = countExamples(boxes);
    const undo = putBoxes([box]);
    const said = (edited && !edited.isExample ? t.changed : t.saved)(nameOfBox(box));
    notify(examples > 0 ? `${said} ${t.examplesGone}` : said, { label: words.undo, run: undo });
    suggestBox(null);
    if (edited || suggestion) leaveForm(box.id);
  };
  const remove = (box: Box) => {
    // Several in a row make one message: none of them loses its way back.
    const undos = [removeBox(box.id), ...(deleted.takeAway() ? deleted.undos : [])];
    deleted.undos = undos;
    deleted.takeAway = notify(undos.length === 1 ? t.removed(nameOfBox(box)) : t.removedMany(undos.length), {
      label: words.undo, run: () => undos.forEach((undo) => undo()),
    });
    leaveForm();
  };

  return (
    <Page title={words.nav.boxes} className={styles.screen}>
      <div className={styles.left}>
        {stuck && <Freshness />}
        <Mark>{t.title(boxes.length, boxes.filter((box) => box.visible).length)}</Mark>
        {volumes.length > 0 && <p className={styles.lead}>{t.range(formatLitres(Math.min(...volumes), language), formatLitres(Math.max(...volumes), language))}</p>}
        <BoxList boxes={boxes} nameOfBox={nameOfBox} onEdit={showForm} onAdd={() => showForm(null)} onImport={() => setImporting(true)} />
        <BackupPanel />
      </div>
      <div className={styles.right} ref={form}>
        <BoxForm
          key={edited?.id ?? `new ${JSON.stringify(suggestion)}`}
          box={edited}
          suggestion={suggestion}
          title={edited ? t.editTitle(nameOfBox(edited)) : t.addTitle}
          onSave={save}
          onRemove={edited && !edited.isExample ? () => remove(edited) : undefined}
          onCancel={edited ? () => leaveForm(edited.id) : undefined}
        />
      </div>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </Page>
  );
};

export default BoxesScreen;
