// The instructions of a step. Product names are printed as typed: the app does
// not know their gender nor their plural, so no sentence depends on them.
import type { Language } from '../domain/types.ts';
import { texts } from '../i18n/language.tsx';
import type { Arrangement, Place, StepFacts } from './stepFacts.ts';

const EN_NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const FR_NUMBERS = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const inWords = (words: readonly string[]) => (n: number): string => words[n] ?? String(n);
const en = inWords(EN_NUMBERS);
const fr = inWords(FR_NUMBERS);

export const stepTexts = texts(
  {
    posture: { flat: 'Flat', edge: 'On its edge', upright: 'Standing up' },
    level: (n: number) => `layer ${n}`,
    side: { left: 'on the left', middle: 'in the middle', right: 'on the right', all: '' },
    depth: { back: 'at the back', middle: 'in the middle', front: 'at the front', all: '' },
    everywhere: 'from wall to wall',
    asDrawn: 'where the drawing shows',
    row: 'Side by side.',
    file: 'One behind the other, from the back.',
    grid: (rows: number, perRow: number): string => `${capital(en(rows))} rows of ${en(perRow)}.`,
    turned: (along: number, across: number): string => `${along} lengthwise, ${across} across.`,
    on: (names: string) => `On top of: ${names}.`,
  },
  {
    posture: { flat: 'À plat', edge: 'Sur la tranche', upright: 'Debout' },
    level: (n: number) => `niveau ${n}`,
    side: { left: 'à gauche', middle: 'au milieu', right: 'à droite', all: '' },
    depth: { back: 'au fond', middle: 'au milieu', front: 'devant', all: '' },
    everywhere: 'd’un bord à l’autre',
    asDrawn: 'aux places dessinées',
    row: 'Côte à côte.',
    file: 'L’un derrière l’autre, en partant du fond.',
    grid: (rows: number, perRow: number): string => `${capital(fr(rows))} rangées de ${fr(perRow)}.`,
    turned: (along: number, across: number): string => `${along} en long, ${across} en travers.`,
    on: (names: string) => `Par-dessus\u00a0: ${names}.`,
  },
);

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const placeInWords = ({ side, depth }: Place, language: Language): string => {
  const t = stepTexts[language];
  if (side === 'all' && depth === 'all') return t.everywhere;
  if (side === 'all') return t.depth[depth];
  if (depth === 'all' || depth === 'middle') return t.side[side];
  return side === 'middle' ? t.depth[depth] : `${t.depth[depth]}, ${t.side[side]}`;
};

const arrangementInWords = ({ kind, rows, perRow }: Arrangement, language: Language): string => {
  const t = stepTexts[language];
  if (kind === 'row' || kind === 'file') return t[kind];
  return kind === 'grid' ? t.grid(rows, perRow) : '';
};

/** How far apart the groups may be for the words to help more than the drawing. */
const MOST_GROUPS = 3;

/** "Flat, layer 1, on the left. Two rows of three." `names`: the products, as printed elsewhere. */
export const instruction = (facts: StepFacts, names: readonly string[], language: Language): string => {
  const t = stepTexts[language];
  const { groups } = facts;
  const place = groups.length === 1 ? placeInWords(groups[0].place, language)
    : groups.length <= MOST_GROUPS ? groups.map((group) => `${group.count} ${placeInWords(group.place, language)}`).join(', ') : t.asDrawn;
  const where = capital([facts.posture && t.posture[facts.posture], t.level(facts.level), place].filter(Boolean).join(', '));
  return [
    `${where}.`,
    facts.turned ? t.turned(facts.turned.along, facts.turned.across) : arrangementInWords(facts.arrangement, language),
    facts.on.length > 0 && facts.on.length <= 2 ? t.on(facts.on.map((product) => names[product]).join(', ')) : '',
  ].filter(Boolean).join(' ');
};
