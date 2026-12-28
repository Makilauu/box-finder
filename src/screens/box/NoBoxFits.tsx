import type { ReactNode } from 'react';
import { suggestBox } from '../../app/boxesState.ts';
import { Freshness } from '../../app/Freshness.tsx';
import { Page } from '../../app/Page.tsx';
import { go, href } from '../../app/routes.ts';
import { appStore, findBoxes, isOutOfDate, setDraft, useApp } from '../../app/state.ts';
import { isBlank } from '../../domain/order.ts';
import { smallestBox } from '../../domain/search.ts';
import type { Blocker, Order, Search, Size } from '../../domain/types.ts';
import { BesideBox } from '../../drawing/BesideBox.tsx';
import { Shapes } from '../../drawing/BoxDrawing.tsx';
import { drawPile } from '../../drawing/pile.ts';
import { common, nameOf } from '../../i18n/common.ts';
import { formatLength, formatMark, formatSize } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { boxTexts } from './boxTexts.ts';
import styles from './NoBoxFits.module.css';

/** The order that is on the screen, with these products allowed to lie down. */
const letLieDown = (products: readonly number[]): void => {
  const { draft } = appStore.get();
  const filled = draft.lines.filter((line) => !isBlank(line));
  const chosen = new Set(products.map((product) => filled[product]?.id));
  setDraft({ ...draft, lines: draft.lines.map((line) => (chosen.has(line.id) ? { ...line, upright: false } : line)) });
};

/** No box works: which product, which side, how much room there is, and what can be done about it. `blockers` holds one at least. */
export const NoBoxFits = ({ search: { order, margin, blockers } }: { search: Search }) => {
  const { blocked: t } = useTexts(boxTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const unit = useApp((state) => state.settings.unit);
  const outOfDate = useApp(isOutOfDate);
  const [first, ...others] = blockers;
  const withUnit = (units: number) => `${formatLength(units, unit, language)}\u00a0${words.units[unit]}`;
  const name = ({ product }: Blocker) => nameOf(order.products[product].name, product, words);
  const names = (list: readonly Blocker[]) => list.map(name).join(', ');
  const says = (blocker: Blocker): string => (blocker.reason === 'together' ? t.together : t[blocker.reason](name(blocker), withUnit(blocker.side), withUnit(blocker.room), formatMark(blocker.closest, unit, language)));
  const { length, width, height } = first.closest;
  const tooLong = first.reason === 'size' && first.room === Math.max(length, width, height) - 2 * margin;
  const standing = blockers.filter(({ reason }) => reason === 'upright');
  const needed = smallestBox(order, margin);

  return (
    <Page title={tooLong ? t.long : t.title[first.reason]} className={styles.screen}>
      <div className={styles.says}>
        <Freshness />
        <Mark>{tooLong ? t.long : t.title[first.reason]}</Mark>
        <div role="status" className={styles.reasons}>
          <p className={styles.lead}>{says(first)}</p>
          {first.reason !== 'together' && others.length > 0 && <Others blockers={others} like={first} names={names} says={says} />}
        </div>
        {!outOfDate && (
          <Panel title={t.ways}>
            <ul className={styles.ways}>
              {standing.length > 0 && <Way text={t.lie(names(standing))}><Button look="solid" onClick={() => { letLieDown(standing.map(({ product }) => product)); void findBoxes(); }}>{t.lieButton}</Button></Way>}
              {blockers.some(({ reason }) => reason === 'gap') && <Way text={t.noGap}><Button look="solid" onClick={() => { setDraft({ ...appStore.get().draft, margin: 0 }); void findBoxes(); }}>{t.noGapButton}</Button></Way>}
              <Way text={t.add(formatSize(needed, unit, language))}>
                <Button look={first.reason === 'size' || first.reason === 'together' ? 'solid' : 'hollow'} onClick={() => { suggestBox(needed); go('boxes'); }}>{t.addButton}</Button>
              </Way>
              {first.reason === 'together' && <Way text={t.split} />}
              <Way text={t.check}><ButtonLink href={href('order')}>{t.checkButton}</ButtonLink></Way>
            </ul>
          </Panel>
        )}
      </div>
      <Picture blocker={first} order={order} margin={margin} withoutUnit={(units) => formatLength(units, unit, language)} label={first.reason === 'together' ? t.pile : t.picture(name(first))} />
    </Page>
  );
};

/** The other products in the same case in one line, those stopped by something else each in its own. */
const Others = ({ blockers, like, names, says }: { blockers: readonly Blocker[]; like: Blocker; names: (list: readonly Blocker[]) => string; says: (blocker: Blocker) => string }) => {
  const { blocked: t } = useTexts(boxTexts);
  const same = blockers.filter(({ reason }) => reason === like.reason);
  return (
    <>
      {same.length > 0 && <p>{t.others(names(same))}</p>}
      {blockers.filter(({ reason }) => reason !== like.reason).map((blocker) => <p key={blocker.product}>{says(blocker)}</p>)}
    </>
  );
};

const Way = ({ text, children }: { text: string; children?: ReactNode }) => <li><span>{text}</span>{children}</li>;

/** Turns the box so that the side to compare is along the length, or leaves it upwards. */
const facing = ({ length, width, height }: Size, room: number): { box: Size; along: 'length' | 'height' } => {
  if (length === room) return { box: { length, width, height }, along: 'length' };
  if (width === room) return { box: { length: width, width: length, height }, along: 'length' };
  return { box: { length, width, height }, along: 'height' };
};

interface PictureProps {
  blocker: Blocker;
  order: Order;
  margin: number;
  withoutUnit: (units: number) => string;
  label: string;
}

const PILE = { width: 560, height: 480 };

const Picture = ({ blocker: { product, reason, side, room, closest }, order, margin, withoutUnit, label }: PictureProps) => {
  if (reason === 'together') {
    const shapes = drawPile(order.products.map((p, position) => ({ ...p, position })), PILE);
    return <svg className={styles.picture} viewBox={`0 0 ${PILE.width} ${PILE.height}`} role="img" aria-label={label}><Shapes shapes={shapes} /></svg>;
  }
  const { length, width, height } = order.products[product];
  const { box, along } = reason === 'upright' ? { box: closest, along: 'height' as const } : facing(closest, room + 2 * margin);
  // The two sides that are not to blame, the larger one on the ground.
  const rest = reason === 'upright' ? [length, width] : [length, width, height].sort((a, b) => b - a);
  if (reason !== 'upright') rest.splice(rest.indexOf(side), 1);
  const [larger, smaller] = rest;
  const piece = along === 'length' ? { length: side, width: larger, height: smaller } : { length: larger, width: smaller, height: side };
  return <BesideBox className={styles.picture} box={box} piece={piece} product={product} side={withoutUnit(side)} room={withoutUnit(room)} along={along} label={label} />;
};
