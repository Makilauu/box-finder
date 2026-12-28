import { useMemo } from 'react';
import type { Size } from '../../domain/types.ts';
import { INK, INSIDE, KRAFT, patternOf } from '../../drawing/patterns.ts';
import { skinOf } from '../../drawing/skins.ts';
import { common } from '../../i18n/common.ts';
import { useTexts } from '../../i18n/language.tsx';
import type { PackedBox, PlacedItem } from '../../packing/types.ts';
import { Panel } from '../../ui/Panel.tsx';
import styles from './LayersPanel.module.css';
import { packingTexts } from './packingTexts.ts';

interface Props {
  size: Size;
  packed: Pick<PackedBox, 'items' | 'steps'>;
  /** The step waiting to go in, from 1. */
  step: number;
  onGo: (step: number) => void;
}

/** With more layers than this, only the current one and its neighbours are shown. */
const MOST_SHOWN = 3;
const WIDTH = 200;

/** Each layer of the box seen from above: what is in, what goes in now, what comes later. */
export const LayersPanel = ({ size, packed, step, onGo }: Props) => {
  const t = useTexts(packingTexts);
  const levels = useMemo(() => [...new Set(packed.steps.map(({ level }) => level))], [packed]);
  const current = packed.steps[Math.min(step, packed.steps.length) - 1].level;
  const at = levels.indexOf(current);
  const from = levels.length <= MOST_SHOWN ? 0 : Math.min(Math.max(0, at - 1), levels.length - MOST_SHOWN);
  return (
    <Panel title={t.layers} className={styles.panel}>
      <ul className={styles.layers}>
        {/* The top layer first, as in the box. */}
        {levels.slice(from, from + MOST_SHOWN).reverse().map((level) => (
          <li key={level}><Layer size={size} packed={packed} step={step} level={level} current={level === current} onGo={onGo} /></li>
        ))}
      </ul>
    </Panel>
  );
};

/** One path for many pieces: light to draw, even with a thousand of them. */
const outline = (pieces: readonly PlacedItem[], scale: number): string => pieces.map(({ x, y, length, width }) => {
  const [left, top, across, down] = [x, y, length, width].map((v) => v * scale);
  const [w, h] = [Math.max(0.5, across - 1.6).toFixed(1), Math.max(0.5, down - 1.6).toFixed(1)];
  return `M${(left + 0.8).toFixed(1)} ${(top + 0.8).toFixed(1)}h${w}v${h}h-${w}z`;
}).join('');

const Layer = ({ size, packed, step, level, current, onGo }: Props & { level: number; current: boolean }) => {
  const t = useTexts(packingTexts);
  const words = useTexts(common);
  const height = (size.width / size.length) * WIDTH;
  const { steps, through } = useMemo(() => {
    const scale = WIDTH / size.length;
    const mine = packed.steps.flatMap((one, index) => (one.level === level ? [{ ...one, index }] : []));
    const { z } = packed.items[mine[0].items[0]];
    return {
      steps: mine.map(({ index, product, count, items }) => ({ index, product, count, path: outline(items.map((i) => packed.items[i]), scale) })),
      // Pieces from below that come up through this layer: the place is taken, even though nothing goes in there.
      through: outline(packed.items.filter((item) => item.z < z && item.z + item.height > z), scale),
    };
  }, [size, packed, level]);
  const items = words.items(steps.reduce((sum, { count }) => sum + count, 0));
  return (
    <button type="button" aria-current={current && step <= packed.steps.length ? 'step' : undefined} aria-label={`${t.layer(level, items)}. ${t.goToLayer(level)}`} onClick={() => onGo(steps[0].index + 1)}>
      <svg viewBox={`0 0 ${WIDTH} ${height.toFixed(1)}`} aria-hidden="true">
        <rect width={WIDTH} height={height} fill={INSIDE.floor} />
        {through && <path d={through} fill={INK} fillOpacity="0.2" />}
        {steps.map(({ index, product, path }) => {
          const now = index + 1 === step;
          const later = index + 1 > step;
          const solid = patternOf(product).name === 'solid';
          return (
            <path
              key={index}
              d={path}
              fill={later ? 'none' : solid ? INK : skinOf(product).faces[0]}
              stroke={later ? 'rgb(26 34 53 / 70%)' : solid ? KRAFT : INK}
              strokeWidth={now ? 3 : 1.4}
              strokeDasharray={later ? '5 4' : undefined}
            />
          );
        })}
      </svg>
      <span>{t.layer(level, items)}</span>
    </button>
  );
};
