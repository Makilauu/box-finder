import type { Settings } from '../../domain/settings.ts';
import { UNITS } from '../../domain/types.ts';
import { common } from '../../i18n/common.ts';
import { today } from '../../i18n/format.ts';
import { useTexts } from '../../i18n/language.tsx';
import { endOf, type FormProblem, type OfferForm, termsOf } from '../../offer/form.ts';
import { Field, Select } from '../../ui/Field.tsx';
import { Panel } from '../../ui/Panel.tsx';
import styles from './ClientPanel.module.css';
import { offerScreenTexts } from './offerScreenTexts.ts';

interface Props {
  form: OfferForm;
  settings: Settings;
  problems: readonly FormProblem[];
  /** The client who already has an offer with this reference, if it is someone else. */
  usedFor?: string;
  onForm: (changes: Partial<OfferForm>) => void;
  onSettings: (changes: Partial<Settings>) => void;
}

/** Who gets the offer, and who sends it. The sender is remembered for the next ones. */
export const ClientPanel = ({ form, settings, problems, usedFor, onForm, onSettings }: Props) => {
  const t = useTexts(offerScreenTexts);
  const words = useTexts(common);
  const wrong = (what: FormProblem['what']) => problems.some((problem) => problem.what === what);
  return (
    <Panel title={t.whoFor}>
      <div className={styles.fields}>
        <Field label={t.client} value={form.client} maxLength={80} onChange={(event) => onForm({ client: event.target.value })} />
        <Field
          label={t.reference}
          value={form.reference}
          maxLength={40}
          help={usedFor === undefined ? undefined : t.referenceUsed(usedFor)}
          onChange={(event) => onForm({ reference: event.target.value, ownReference: true })}
        />
        <Field label={t.validUntil} type="date" value={endOf(form, today())} error={wrong('date') ? t.problems.date : undefined} onChange={(event) => onForm({ validUntil: event.target.value })} />
        <Field label={t.company} value={settings.company} maxLength={80} autoComplete="organization" onChange={(event) => onSettings({ company: event.target.value })} />
        <Field
          label={t.email}
          type="email"
          value={settings.email}
          maxLength={120}
          autoComplete="email"
          placeholder={t.emailExample}
          error={wrong('email') ? t.problems.email : undefined}
          onChange={(event) => onSettings({ email: event.target.value })}
        />
        <Select label={t.language} value={form.language} onChange={(event) => onForm({ language: event.target.value === 'fr' ? 'fr' : 'en' })}>
          <option value="en">{t.languages.en}</option>
          <option value="fr">{t.languages.fr}</option>
        </Select>
        <Select label={t.unit} value={termsOf(form, settings).unit} onChange={(event) => onForm({ unit: UNITS.find((unit) => unit === event.target.value) })}>
          {UNITS.map((unit) => <option key={unit} value={unit}>{words.unitNames[unit]}</option>)}
        </Select>
        <Field className={styles.note} label={t.note} value={form.note} maxLength={300} placeholder={t.noteExample} onChange={(event) => onForm({ note: event.target.value })} />
      </div>
      {!settings.email.trim() && <p className={styles.help}>{t.noEmail}</p>}
    </Panel>
  );
};
