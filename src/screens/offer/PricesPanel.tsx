import { useState } from 'react';
import { MoneyFields } from '../../app/MoneyFields.tsx';
import { href } from '../../app/routes.ts';
import type { Settings } from '../../domain/settings.ts';
import type { BoxResult, Currency, Search, Vat } from '../../domain/types.ts';
import { common } from '../../i18n/common.ts';
import { formatMark } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { forChoice, type FormProblem, type OfferForm, priceText, termsOf } from '../../offer/form.ts';
import { formatPrice, readPrice, total, typedPrice } from '../../offer/money.ts';
import { summaryOf } from '../../offer/offerTexts.ts';
import { Button } from '../../ui/Button.tsx';
import { Input } from '../../ui/Field.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { Switch } from '../../ui/Switch.tsx';
import { notify } from '../../ui/toast.ts';
import { offerScreenTexts } from './offerScreenTexts.ts';
import styles from './PricesPanel.module.css';

interface Props {
  search: Search;
  form: OfferForm;
  settings: Settings;
  problems: readonly FormProblem[];
  onForm: (changes: Partial<OfferForm>) => void;
}

const FIRST = 5;

/** Which boxes to offer, and the price of each. */
export const PricesPanel = ({ search, form, settings, problems, onForm }: Props) => {
  const t = useTexts(offerScreenTexts);
  const words = useTexts(common);
  const [all, setAll] = useState(false);
  const { currency, vat } = termsOf(form, settings);
  const results = forChoice(search.results);
  const shown = all ? results : results.filter(({ box }, i) => i < FIRST || form.offered.includes(box.id));
  const wrong = new Set(problems.flatMap((problem) => (problem.what === 'price' ? [problem.box] : [])));

  return (
    <Panel
      title={t.boxesAndPrices}
      actions={(
        <MoneyFields
          currency={currency}
          vat={vat}
          onChange={(change, message) => {
            onForm(change);
            notify(message);
          }}
        />
      )}
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t.offerIt}</th>
            <th scope="col">{t.needed}</th>
            <th scope="col">{t.perBox}</th>
            <th scope="col">{t.total}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((result) => (
            <Row
              key={result.box.id}
              result={result}
              settings={settings}
              currency={currency}
              vat={vat}
              shipments={search.order.shipments}
              price={priceText(form, result, settings)}
              offered={form.offered.includes(result.box.id)}
              wrong={wrong.has(result.box.id)}
              onOffer={(on) => onForm({ offered: on ? [...form.offered, result.box.id] : form.offered.filter((id) => id !== result.box.id) })}
              onPrice={(price) => onForm({ prices: { ...form.prices, [result.box.id]: price } })}
            />
          ))}
        </tbody>
      </table>
      <div className={styles.foot}>
        {results.length > FIRST && <Button look="plain" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.seeLess : t.seeAll(results.length)}</Button>}
        <p>{t.pricesOnly} <a href={href('boxes')}>{words.nav.boxes}</a>.</p>
      </div>
    </Panel>
  );
};

interface RowProps {
  result: BoxResult;
  settings: Settings;
  currency: Currency;
  vat: Vat;
  shipments: number;
  price: string;
  offered: boolean;
  wrong: boolean;
  onOffer: (on: boolean) => void;
  onPrice: (price: string) => void;
}

const Row = ({ result, settings, currency, vat, shipments, price, offered, wrong, onOffer, onPrice }: RowProps) => {
  const t = useTexts(offerScreenTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const mark = formatMark(result.size, settings.unit, language);
  const name = result.box.name.trim();
  const said = name ? `${mark}, ${name}` : mark;
  const boxes = result.boxes * shipments;
  const typed = readPrice(price, currency);
  // A price typed for this client shows, next to the usual one: it must not reach another by mistake.
  const usual = result.box.price;
  // In another money than My boxes, the same figure is another price.
  const otherMoney = currency !== settings.currency || vat !== settings.vat;
  const isSpecial = usual !== undefined && (otherMoney || typed.state === 'empty' || (typed.state === 'ok' && typed.price !== usual));
  const sum = !offered ? t.notOffered : typed.state === 'ok' ? formatPrice(total(typed.price, boxes), currency, language) : typed.state === 'empty' ? t.onRequest : t.badPrice;
  return (
    <tr data-off={!offered || undefined}>
      <th scope="row">
        <div className={styles.box}>
          <Switch checked={offered} onChange={onOffer} label={t.offerNamed(said)} />
          <span className={styles.size}>
            <Mark as="span" max={32} min={20}>{mark}</Mark>
            {name && <span className={styles.name}>{name}</span>}
          </span>
        </div>
      </th>
      <td>{summaryOf(boxes, result.fill, language)}</td>
      <td>
        <Input inputMode="decimal" className={styles.price} aria-label={t.perBoxNamed(said)} value={price} invalid={wrong} placeholder={t.onRequest} onChange={(event) => onPrice(event.target.value)} />
        {isSpecial && <span className={styles.usual}>{t.usual(otherMoney ? `${formatPrice(usual, settings.currency, language)} ${words.vat[settings.vat]}` : typedPrice(usual, settings.currency, language))}</span>}
      </td>
      <td className={styles.total}>{sum}</td>
    </tr>
  );
};
