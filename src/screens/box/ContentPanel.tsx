import { href } from '../../app/routes.ts';
import { useApp } from '../../app/state.ts';
import { type MaybePlan, planOf } from '../../app/usePlans.ts';
import { tightRoom } from '../../domain/fit.ts';
import type { BoxResult, Search } from '../../domain/types.ts';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { Swatch } from '../../drawing/Swatch.tsx';
import { common, nameOf } from '../../i18n/common.ts';
import { formatLength, formatMark, formatNumber } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { addressOf } from '../../links/envelope.ts';
import { packingLink } from '../../links/packingLink.ts';
import type { BoxGroup } from '../../packing/groups.ts';
import { countIn, waysToLie } from '../../steps/stepFacts.ts';
import { Select } from '../../ui/Field.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { QrCode } from '../../ui/QrCode.tsx';
import { StepsFailed } from '../../ui/StepsFailed.tsx';
import { boxTexts } from './boxTexts.ts';
import styles from './ContentPanel.module.css';

interface Props {
  search: Search;
  result: BoxResult;
  plan: MaybePlan;
  groups: readonly BoxGroup[];
  group: number;
  onGroup: (group: number) => void;
  className?: string;
}

/** What goes in the box and which way up, with the way to the packing steps. */
export const ContentPanel = ({ search: { order, margin }, result, plan: maybe, groups, group, onGroup, className }: Props) => {
  const t = useTexts(boxTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const plan = planOf(maybe);
  const packed = groups[group]?.packed;
  const room = plan ? tightRoom(plan, result.size, margin) : null;
  const address = addressOf(packingLink({ language, unit, boxName: result.box.name, size: result.size, margin, order }));

  const lies = (product: number): string => {
    if (!packed) return maybe === undefined ? '…' : '';
    return waysToLie(order.products, packed, product).map(({ posture, height }) => {
      const said = words.posture[posture ?? 'any'];
      // Flat says it all. A piece on its edge can stand on two of them: the height settles it.
      return posture === 'edge' || posture === 'upright' ? t.high(said, `${formatLength(height, unit, language)}\u00a0${words.units[unit]}`) : said;
    }).join('. ');
  };

  return (
    <Panel
      className={[styles.panel, className].filter(Boolean).join(' ')}
      title={t.inside}
      actions={groups.length > 1 && (
        <Select inline aria-label={t.which} value={group} onChange={(event) => onGroup(Number(event.target.value))}>
          {groups.map(({ from, to }, i) => <option key={from} value={i}>{from === to ? t.one(from) : t.many(from, to)}</option>)}
        </Select>
      )}
    >
      <div className={styles.columns}>
        <div className={styles.main}>
          <table className={styles.table}>
            <thead>
              <tr><th scope="col">{t.product}</th><th scope="col">{t.size(words.unitsInText[unit])}</th><th scope="col">{t.items}</th><th scope="col">{t.how}</th></tr>
            </thead>
            <tbody>
              {order.products.map((product, i) => {
                const count = packed ? countIn(packed, i) : product.quantity;
                return count > 0 && (
                  // The products of an answer never move: the position is a sound key.
                  <tr key={i}>
                    <th scope="row"><span className={styles.product}><Swatch product={i} numbered={order.products.length >= NUMBERED_FROM} /><span>{nameOf(product.name, i, words)}</span></span></th>
                    <td>{formatMark(product, unit, language).replaceAll('×', ' × ')}</td>
                    <td>{formatNumber(count, language, 0)}</td>
                    <td>{lies(i)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {maybe === undefined && <p className={styles.note} role="status">{t.looking}</p>}
          {maybe === 'failed' && <StepsFailed />}
          {room !== null && (
            <p className={styles.note}>
              {room === 0 ? t.exact(t.within[unit]) : t.tight(`${formatLength(room, unit === 'in' ? 'in' : 'mm', language)}\u00a0${unit === 'in' ? words.unitsInText.in : 'mm'}`, t.within[unit])}
            </p>
          )}
        </div>
        <div className={styles.start}>
          <QrCode value={address} label={t.scan} size={126} most={81} />
          <a href={href('packing')}>{t.start}</a>
        </div>
      </div>
    </Panel>
  );
};
