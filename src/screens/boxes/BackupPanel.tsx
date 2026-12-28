import { useState } from 'react';
import { restoreBackup } from '../../app/boxesState.ts';
import { useOffers } from '../../app/offerState.ts';
import { useApp } from '../../app/state.ts';
import { type Backup, readBackup, writeBackup } from '../../domain/backup.ts';
import { common } from '../../i18n/common.ts';
import { formatDay, today } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { saveFile } from '../../ui/saveFile.ts';
import { notify } from '../../ui/toast.ts';
import styles from './BackupPanel.module.css';
import { boxesTexts } from './boxesTexts.ts';

/** Everything in a file, and back. */
export const BackupPanel = () => {
  const { backup: t, csv } = useTexts(boxesTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const boxes = useApp((state) => state.boxes);
  const settings = useApp((state) => state.settings);
  const offers = useOffers((state) => state.offers);
  const [ready, setReady] = useState<Backup | null>(null);

  const save = () => {
    const day = today();
    saveFile(new Blob([writeBackup({ day, boxes: [...boxes], offers, settings })], { type: 'application/json' }), `${t.file}-${day}.json`);
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text().catch(() => null);
    const backup = text === null ? null : readBackup(text);
    if (backup) setReady(backup);
    else notify(text === null ? csv.unreadable : t.wrong);
  };

  return (
    <Panel title={t.title}>
      <div className={styles.body}>
        <p>{t.text}</p>
        <div className={styles.buttons}>
          <Button onClick={save}>{t.save}</Button>
          <label className={styles.file}>
            <input
              type="file"
              className="unseen"
              accept=".json,application/json"
              onChange={(event) => {
                void open(event.target.files?.[0]);
                event.target.value = ''; // the same file can be chosen again
              }}
            />
            <span>{t.restore}</span>
          </label>
        </div>
      </div>
      {ready && (
        <Dialog title={t.restore} closeLabel={words.close} onClose={() => setReady(null)}>
          <div className={styles.ask}>
            <p>{t.ask(ready.day && formatDay(ready.day, language), words.boxes(ready.boxes.length), t.offers(ready.offers.length))}</p>
            {ready.settings.email !== settings.email && <p><strong>{t.otherEmail(ready.settings.email)}</strong></p>}
            <Button
              look="solid"
              onClick={() => {
                notify(t.done, { label: words.undo, run: restoreBackup(ready) });
                setReady(null);
              }}
            >
              {t.confirm}
            </Button>
          </div>
        </Dialog>
      )}
    </Panel>
  );
};
