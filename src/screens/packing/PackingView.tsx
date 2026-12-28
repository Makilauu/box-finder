import { useEffect, useMemo, useRef, useState } from 'react';
import { usePlan } from '../../app/usePlans.ts';
import type { LengthUnit, Order, PackingPlan, Size } from '../../domain/types.ts';
import { BoxDrawing } from '../../drawing/BoxDrawing.tsx';
import { NUMBERED_FROM } from '../../drawing/patterns.ts';
import { Piece, pieceScale } from '../../drawing/Piece.tsx';
import { Swatch } from '../../drawing/Swatch.tsx';
import { common, nameOf } from '../../i18n/common.ts';
import { formatMark, formatNumber, formatSize, litres, lowerFirst } from '../../i18n/format.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import type { PackedBox } from '../../packing/types.ts';
import { groupsOf, piecesByStep } from '../../packing/groups.ts';
import { sceneContent } from '../../scene3d/content.ts';
import { PackingCanvas } from '../../scene3d/PackingCanvas.tsx';
import type { PackingScene, SceneView } from '../../scene3d/packingScene.ts';
import { TurnButtons } from '../../scene3d/TurnButtons.tsx';
import { describeStep } from '../../steps/stepFacts.ts';
import { instruction } from '../../steps/stepTexts.ts';
import { Button } from '../../ui/Button.tsx';
import { BackIcon } from '../../ui/icons.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { StepsFailed } from '../../ui/StepsFailed.tsx';
import { useFocusOnTitle } from '../../ui/useFocusOnTitle.ts';
import { useMedia, useWide } from '../../ui/useMedia.ts';
import { LayersPanel } from './LayersPanel.tsx';
import styles from './PackingView.module.css';
import { packingTexts } from './packingTexts.ts';
import { usePlayer } from './usePlayer.ts';

export interface PackingViewProps {
  /** One shipment is packed. */
  order: Order;
  size: Size;
  /** Name or reference of the box, may be empty. */
  boxName: string;
  unit: LengthUnit;
  margin: number;
}

/** How to pack one kind of box, step by step. Used by the seller, by the client and behind the QR code. */
export const PackingView = (props: PackingViewProps) => {
  const t = useTexts(packingTexts);
  const plan = usePlan(props.order, props.size, props.margin);
  if (plan && plan !== 'failed') return <Steps {...props} plan={plan} />;
  return (
    <main className={styles.message}>
      {plan === 'failed' ? <StepsFailed /> : <p role="status">{plan === null ? t.impossible : t.working}</p>}
    </main>
  );
};

/** The buttons of the views lie over the picture: the box leaves them a column, or two lines on a tablet. On a phone they are below. */
const margins = (view: SceneView | 'free') => {
  if (window.innerWidth >= 1100) return { right: view === '3d' ? 40 : 100 };
  return window.innerWidth > 720 ? { bottom: 104 } : {};
};
/** With more steps than this, a bar cut into steps says nothing any more. */
const MOST_CELLS = { computer: 24, phone: 10, smallPhone: 4 };
/** Longer names are written smaller on a phone, where the instruction must stay in sight. */
const LONG_NAME = 16;
/** A box filled less than this has gaps to fill before it is closed. */
const FULL = 0.97;

const Steps = ({ order, size, boxName, unit, plan }: PackingViewProps & { plan: PackingPlan }) => {
  const t = useTexts(packingTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const wide = useWide();
  const isComputer = useMedia('(min-width: 1100px)');
  const isSmallPhone = useMedia('(max-width: 370px)');
  const mostCells = MOST_CELLS[isComputer ? 'computer' : isSmallPhone ? 'smallPhone' : 'phone'];
  const [group, setGroup] = useState(0);
  const [scene, setScene] = useState<PackingScene | null>(null);
  const [no3D, setNo3D] = useState(false);
  const [view, setView] = useState<SceneView | 'free'>('3d');

  const groups = useMemo(() => groupsOf(plan.contents), [plan]);
  const { packed, from, to } = groups[group];
  const { steps } = packed;
  const total = steps.length;
  const drawable = steps.every((step) => step.items.length > 0);
  // One by one: a function takes some hundred thousand values at most, and a large order has more pieces than that.
  const tallest = useMemo(() => plan.contents.reduce((most, box) => box.items.reduce((high, item) => Math.max(high, item.height), most), 0), [plan]);
  const numbered = order.products.length >= NUMBERED_FROM;
  const content = useMemo(() => (drawable ? sceneContent(size, packed, { tallest, numbered }) : null), [size, packed, tallest, numbered, drawable]);
  const player = usePlayer(scene, total, String(group));
  const { step } = player;
  const finished = step > total;

  const names = useMemo(() => order.products.map((product, i) => nameOf(product.name, i, words)), [order, words]);
  // One step at a time: a box may hold thousands of them.
  const sentence = useMemo(() => {
    const facts = finished ? null : describeStep(size, order.products, packed, step - 1);
    return facts ? instruction(facts, names, language) : '';
  }, [finished, step, size, order, packed, names, language]);
  const which = plan.boxes === 1 ? '' : from === to ? t.boxOf(String(from), String(plan.boxes)) : t.boxes(from, to, plan.boxes);
  const stepName = t.step(step, total);
  // "Box 1 of 3, step 2 of 4"
  const title = finished ? (which ? t.boxDone(which) : t.done) : which ? `${which}, ${lowerFirst(stepName)}` : stepName;

  const now = steps[Math.min(step, total) - 1];
  const name = names[now.product];
  // From the counts of the steps: thousands of pieces are not placed one by one.
  const fill = steps.reduce((sum, { product, count }) => sum + count * litres(order.products[product]), 0) / litres(size);
  const says = finished
    ? `${t.allIn(words.items(packed.count))} ${fill < FULL ? t.fillGaps : t.close}`
    : sentence;
  const spoken = finished ? `${title}. ${says}` : t.spoken(stepName, `${now.count} × ${name}. ${says}`);
  const forward = () => {
    if (!finished) player.goTo(step + 1);
    else if (group + 1 < groups.length) setGroup(group + 1);
    else {
      setGroup(0);
      player.goTo(1);
    }
  };

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest('input, select, textarea, dialog');
      if (typing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight') player.goTo(step + 1);
      else if (event.key === 'ArrowLeft') player.goTo(step - 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  });

  const main = useRef<HTMLElement>(null);
  useFocusOnTitle(main);

  const flat = no3D || !content;
  // A drawing that does not move shows the step once it is done.
  const inside = useMemo(() => piecesByStep(packed).slice(0, flat ? step : step - 1), [packed, step, flat]);
  const pieces = useMemo(() => inside.flat(), [inside]);

  return (
    <main ref={main} className={styles.view}>
      <div className={styles.main}>
        <section className={styles.text}>
          <h1 className={styles.rank} tabIndex={-1}>{title}</h1>
          {finished ? <Check /> : <Mark as="p" className={styles.count} max={wide ? 260 : 130} min={48}>{`${formatNumber(now.count, language, 0)}×`}</Mark>}
          <div className={styles.words}>
            {!finished && <p className={styles.name} data-long={name.length > LONG_NAME || undefined}><Swatch product={now.product} numbered={numbered} /> <span>{name}</span></p>}
            <p className={styles.where}>{says}</p>
          </div>
          <p className="unseen" aria-live="polite">{spoken}</p>
          <p className={styles.box}><strong>{formatMark(size, unit, language)}</strong> {boxName}</p>
          {order.shipments > 1 && <p>{t.shipment(formatNumber(order.shipments, language, 0))}</p>}
          {groups.length > 1 && (
            <div className={styles.boxes} role="group" aria-label={t.chooseBox}>
              <span aria-hidden="true">{t.box}</span>
              {groups.map(({ from: first, to: last }, i) => (
                <button key={first} type="button" aria-pressed={i === group} aria-label={first === last ? t.chooseOne(first) : t.chooseMany(first, last)} onClick={() => setGroup(i)}>
                  {first === last ? first : `${first}–${last}`}
                </button>
              ))}
            </div>
          )}
        </section>

        <div className={styles.buttons}>
          <Button className={styles.before} aria-label={t.back} disabled={step === 1} onClick={() => player.goTo(step - 1)}><BackIcon /></Button>
          <Button look="solid" size="big" className={styles.next} onClick={forward}>
            {!finished ? t.next : group + 1 < groups.length ? t.nextBox : t.again}
          </Button>
        </div>

        <section className={styles.scene} data-flat={flat || undefined}>
          {(flat || !scene) && <BoxDrawing className={styles.flat} size={size} items={pieces} width={560} height={560} numbered={numbered ? inside : undefined} label={t.picture(spoken)} />}
          {flat && <p className={styles.note}>{drawable ? t.flat : t.tooMany}</p>}
          {!flat && (
            <PackingCanvas
              content={content}
              start={0.5}
              label={t.picture(spoken)}
              frontLabel={t.front}
              backLabel={t.rear}
              onScene={setScene}
              onUnavailable={() => setNo3D(true)}
              onProgress={player.followProgress}
              onEnd={player.ended}
              onView={setView}
              margins={margins}
            />
          )}
        </section>

        {!flat && scene && (
          <div className={styles.views}>
            <div className={styles.angles} role="group" aria-label={t.view}>
              {(['3d', 'top', 'front'] as const).map((angle) => (
                <button key={angle} type="button" aria-pressed={view === angle} onClick={() => scene.setView(angle)}>{t.views[angle]}</button>
              ))}
            </div>
            <TurnButtons scene={scene} />
          </div>
        )}

        <section className={styles.reading}>
          {!flat && scene && (
            <Button onClick={player.playing ? player.pause : player.play}>
              {player.playing ? <PauseIcon /> : <PlayIcon />}{player.playing ? t.pause : t.play}
            </Button>
          )}
          <div className={styles.bar} data-long={total > mostCells || undefined}>
            <div className={styles.cells} aria-hidden="true">
              {total <= mostCells ? steps.map((s, i) => <i key={i} data-done={i + 1 < step || undefined} data-now={i + 1 === step || undefined} data-new-level={(i > 0 && s.level !== steps[i - 1].level) || undefined} />)
                : <i data-done style={{ flex: `0 0 ${((step - 1) / total) * 100}%` }} />}
            </div>
            <input type="range" min={1} max={total + 1} step={1} value={step} aria-label={t.progress} aria-valuetext={spoken} onChange={(event) => player.goTo(Number(event.target.value))} />
          </div>
          {!flat && scene && <Button className={styles.speed} aria-label={t.speed(t.speeds[player.speed])} onClick={player.changeSpeed}>{t.speeds[player.speed]}</Button>}
        </section>

        <div className={styles.layers}>{drawable && <LayersPanel size={size} packed={packed} step={step} onGo={player.goTo} />}</div>
      </div>

      <StillToPack order={order} packed={packed} step={step} names={names} unit={unit} />
    </main>
  );
};

const StillToPack = ({ order, packed, step, names, unit }: { order: Order; packed: PackedBox; step: number; names: readonly string[]; unit: LengthUnit }) => {
  const t = useTexts(packingTexts);
  const language = useLanguage();
  const scale = pieceScale(order.products);
  const inThisBox = new Set(packed.steps.map((s) => s.product));
  return (
    <section className={styles.left}>
      <h2>{t.left}</h2>
      <ul>
        {order.products.map((product, i) => {
          if (!inThisBox.has(i)) return null;
          const left = packed.steps.slice(step - 1).reduce((sum, s) => sum + (s.product === i ? s.count : 0), 0);
          return (
            <li key={i} data-none={left === 0 || undefined}>
              <Piece size={product} product={i} scale={scale} numbered={order.products.length >= NUMBERED_FROM} />
              <span><strong>{formatNumber(left, language, 0)} ×</strong> {names[i]}<small>{formatSize(product, unit, language)}</small></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const Check = () => (
  <svg className={styles.check} viewBox="0 0 190 184" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="34" strokeLinecap="square"><path d="M24 98 70 144 166 36" /></svg>
);
const PlayIcon = () => <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true" fill="currentColor"><path d="M1 0 18 10 1 20z" /></svg>;
const PauseIcon = () => <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true" fill="currentColor"><path d="M1 0h6v20H1zM11 0h6v20h-6z" /></svg>;
