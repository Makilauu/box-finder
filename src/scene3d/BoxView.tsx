import { useMemo, useState } from 'react';
import type { Size } from '../domain/types.ts';
import { BoxDrawing } from '../drawing/BoxDrawing.tsx';
import { common } from '../i18n/common.ts';
import { texts, useTexts } from '../i18n/language.tsx';
import { piecesByStep } from '../packing/groups.ts';
import type { PackedBox } from '../packing/types.ts';
import styles from './BoxView.module.css';
import { sceneContent } from './content.ts';
import { PackingCanvas } from './PackingCanvas.tsx';
import type { PackingScene } from './packingScene.ts';
import { TurnButtons } from './TurnButtons.tsx';

interface Props {
  size: Size;
  /** How the box is filled. Leave out for an empty box. */
  packed?: Pick<PackedBox, 'items' | 'steps'>;
  /** Write the number of each product on it, as in the lists next to it. */
  numbered?: boolean;
  /** What the drawing shows, in words. */
  label: string;
  className?: string;
}

const sideNames = texts(
  { front: 'Front', rear: 'Back' },
  { front: 'Avant', rear: 'Arrière' },
);
const EMPTY = { items: [], steps: [] };
/** The buttons are in a corner: on a narrow screen the box stands above them. */
const margins = () => ({ bottom: window.innerWidth < 720 ? 52 : 34 });
const DRAWN = 600;

/**
 * An open box and its content. The flat drawing comes at once; the 3D one takes
 * its place as soon as it is loaded, from the same angle, and can be turned.
 * It stays flat where there is no 3D, and on paper.
 */
export const BoxView = ({ size, packed = EMPTY, numbered = false, label, className }: Props) => {
  const t = useTexts(sideNames);
  const words = useTexts(common);
  const [scene, setScene] = useState<PackingScene | null>(null);
  const [flat, setFlat] = useState(false);
  const content = useMemo(() => sceneContent(size, packed, { numbered }), [size, packed, numbered]);
  const groups = useMemo(() => (numbered ? piecesByStep(packed) : undefined), [packed, numbered]);
  // Of thousands of tiny pieces, only the count is known.
  const tooMany = packed.steps.some((step) => step.items.length === 0);
  const drawable = !flat && packed.steps.length > 0 && !tooMany;
  return (
    <div className={[styles.view, className].filter(Boolean).join(' ')}>
      {tooMany && <p className={styles.note}>{words.tooManyItems}</p>}
      <BoxDrawing className={scene && drawable ? styles.behind : styles.drawing} size={size} items={packed.items} width={DRAWN} height={DRAWN} numbered={groups} label={scene && drawable ? undefined : label} />
      {drawable && (
        <PackingCanvas content={content} start={packed.steps.length} label={label} frontLabel={t.front} backLabel={t.rear} margins={margins} onScene={setScene} onUnavailable={() => setFlat(true)} />
      )}
      {scene && drawable && <TurnButtons className={styles.buttons} scene={scene} />}
    </div>
  );
};
