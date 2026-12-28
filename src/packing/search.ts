import { fillBox, type FillSettings, type Rules, type Work } from './blocks.ts';
import { minimumBoxes } from './bounds.ts';
import { type Block, blockCount, type Item, keepUpright, type Model } from './model.ts';
import { countPoses, effortOf, gravity } from './steps.ts';

/** One look at the order. It counts work, not seconds: the answer is the same on every machine. */
export interface Look {
  /** Ways of filling tried for each box; doubled at every round. */
  tries: number;
  /** Rounds stop as soon as the number of boxes is proven minimal. */
  rounds: number;
  /** Budget; once spent, the plan is finished with one try per box. */
  work: number;
  /** Starts the "random" choices: a look with another number tries other ways, the same one always answers the same. */
  seed: number;
}

export interface Effort {
  /**
   * From the quickest to the most careful, each starting afresh. The best
   * answer counts, so more looks never do worse than fewer: what a list
   * announces after a quick look, the detailed plan always keeps.
   */
  looks: readonly Look[];
  /** Ways tried afterwards to get a simpler plan with as many boxes. 0 = skip. */
  simplify: number;
}

/** Lower is better, in this order: packing steps (more for turned pieces), orientations, height of the centre of gravity. */
interface Simplicity {
  effort: number;
  poses: number;
  gravity: number;
}

/** One way of filling one box. */
interface Filling extends Simplicity {
  blocks: Block[];
  taken: number[]; // pieces of each product
}

/** What is left of the order at some point, and the fillings worth keeping for it. */
interface Stage {
  remaining: number[];
  fillings: Filling[];
  tries: number;
  random: () => number;
}

/** The whole order, box after box. */
interface Route extends Simplicity {
  boxes: number;
  path: { filling: Filling; repeat: number }[];
}

export interface SearchResult {
  boxes: number;
  lowerBound: number;
  path: { blocks: Block[]; repeat: number }[];
}

const EPS = 1e-9;

// Ways of filling worth trying, best first. Chosen among 576 on training
// orders: these 16 do almost as well as all of them together.
const recipe = (
  order: number, contact: number, usable: number, bigFirst: number, singleLayers: boolean, fewSteps: number
): FillSettings => ({ order, contact, usable, bigFirst, singleLayers, fewSteps, noise: 0 });

const RECIPES: FillSettings[] = [
  recipe(3, 0, 1, 2, false, 1),
  recipe(0, 1, 1, 0, false, 1),
  recipe(1, 1, 4, 1, false, 0),
  recipe(2, 4, 1, 2, true, 1),
  recipe(0, 0, 4, 0, false, 1),
  recipe(3, 0, 4, 0, true, 1),
  recipe(0, 1, 4, 3, false, 0),
  recipe(1, 1, 1, 3, true, 1),
  recipe(0, 4, 1, 0, true, 2),
  recipe(0, 0, 1, 1, false, 0),
  recipe(3, 1, 1, 3, true, 1),
  recipe(0, 1, 1, 3, false, 0),
  recipe(1, 0, 4, 3, true, 1),
  recipe(3, 4, 1, 1, true, 2),
  recipe(2, 0, 1, 0, false, 2),
  recipe(2, 0, 1, 0, false, 1),
];

/** Always the same sequence of "random" numbers (mulberry32). */
const numbersFrom = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const simpler = (a: Simplicity, b: Simplicity): boolean => {
  if (a.effort !== b.effort) return a.effort < b.effort;
  if (a.poses !== b.poses) return a.poses < b.poses;
  return a.gravity < b.gravity * (1 - EPS);
};

const describe = (blocks: Block[], model: Model): Filling => {
  const taken = model.items.map(() => 0);
  for (const b of blocks) taken[b.item] += blockCount(b);
  return { blocks, taken, effort: effortOf(blocks, model), poses: countPoses(blocks), gravity: gravity(blocks, model) };
};

/** Keeps a filling unless another one takes at least the same pieces in a plan at least as simple. */
const keep = (stage: Stage, filling: Filling): void => {
  const covers = (a: Filling, b: Filling) => a.taken.every((n, i) => n >= b.taken[i]);
  if (stage.fillings.some((other) => covers(other, filling) && !simpler(filling, other))) return;
  stage.fillings = stage.fillings.filter((other) => !(covers(filling, other) && !simpler(other, filling)));
  stage.fillings.push(filling);
};

/** Boxes holding one product in one pose: a plain grid. */
const grids = (model: Model, item: Item): Block[] =>
  item.poses.map((p) => {
    const nx = Math.floor(model.X / p.dx);
    const ny = Math.floor(model.Y / p.dy);
    const nz = Math.floor(model.Z / p.dz);
    return {
      item: item.index, pose: p.id, manner: p.manner, dx: p.dx, dy: p.dy, dz: p.dz, nx, ny, nz,
      x1: 0, y1: 0, z1: 0, x2: nx * p.dx, y2: ny * p.dy, z2: nz * p.dz,
    };
  });

const best = (a: Route | null, b: Route | null): Route | null => {
  if (a === null || b === null) return a ?? b;
  if (a.boxes !== b.boxes) return a.boxes < b.boxes ? a : b;
  return simpler(b, a) ? b : a;
};

/** Budget of the search for a simpler plan. */
const SIMPLIFY_WORK = 600_000;

/** Fills box after box, and remembers the fillings found on the way. */
const packer = (model: Model, rules: Rules, { tries: firstTries, rounds, work: budget, seed }: Look, lowerBound: number) => {
  const { items } = model;
  const alone = items.length === 1;
  const work: Work = { left: budget };
  const volumes = items.map((item) => item.volume);
  const load = (counts: number[]): number => counts.reduce((sum, n, i) => sum + n * volumes[i], 0);

  // Full boxes of a single product, offered at every stage where enough is left. Those that hold more pieces than there
  // are never serve: describing them, level by level, takes a long time when a piece is very thin.
  const full = items.map((item) => grids(model, item));
  const capacities = full.map((list) => Math.max(...list.map(blockCount)));
  const fullBoxes: Filling[] = full.flatMap((list, i) => list.filter((grid) => blockCount(grid) <= items[i].quantity).map((grid) => describe([grid], model)));
  const stages = new Map<string, Stage>();

  const stageFor = (remaining: number[]): Stage => {
    const key = remaining.join();
    let stage = stages.get(key);
    if (!stage) {
      stage = { remaining, fillings: [], tries: 0, random: numbersFrom(seed) };
      for (const filling of fullBoxes) {
        if (filling.taken.every((n, i) => n <= remaining[i])) keep(stage, filling);
      }
      stages.set(key, stage);
    }
    return stage;
  };

  // What a piece is worth when choosing what goes in first: its volume, or the
  // share of a box it uses up (a bulky piece with few places to go counts more).
  let worth: number[][] = alone ? [volumes] : [volumes, capacities.map((n) => 1 / n)];

  // Once the number of boxes is known, half of the tries keep the products the way they were measured.
  const upright = keepUpright(model);
  let simplifying = false;

  const explore = (stage: Stage, tries: number): void => {
    while (stage.tries < tries && (work.left > 0 || stage.tries === 0)) {
      const attempt = stage.tries++;
      const settings = attempt < RECIPES.length
        ? RECIPES[attempt]
        : { ...RECIPES[Math.floor(stage.random() * RECIPES.length)], noise: 0.05 + 0.4 * stage.random() };
      const values = worth[attempt % worth.length];
      const blocks = fillBox(simplifying && attempt % 2 === 0 ? upright : model, stage.remaining, values, settings, rules, stage.random, work);
      if (blocks.length > 0) keep(stage, describe(blocks, model));
    }
  };

  /**
   * Packs the order box after box. Without a budget, each box takes the most
   * valuable filling. With a budget (a number of boxes not to exceed), it takes
   * the simplest filling that still leaves its fair share to the next boxes;
   * `slack` = how much of the margin we use, from 0 to 1.
   */
  const unroll = (tries: number, values: number[], most = 0, slack = 0): Route | null => {
    const route: Route = { boxes: 0, effort: 0, poses: 0, gravity: 0, path: [] };
    let next = items.map((item) => item.quantity);
    while (next.some((n) => n > 0)) {
      const remaining = next;
      const boxesLeft = most - route.boxes;
      if (most > 0 && boxesLeft <= 0) return null;
      const stage = stageFor(remaining);
      explore(stage, tries);
      if (stage.fillings.length === 0) return null;
      const score = (f: Filling): number =>
        (most > 0 ? load(f.taken) : f.taken.reduce((sum, n, i) => sum + n * values[i], 0));
      const highest = Math.max(...stage.fillings.map(score));
      let enough = highest;
      if (most > 0) {
        const fairShare = alone ? Math.ceil(remaining[0] / boxesLeft) * volumes[0] : load(remaining) / boxesLeft;
        enough = highest - slack * Math.max(0, highest - fairShare);
      }
      const filling = stage.fillings
        .filter((f) => score(f) >= enough - EPS)
        .reduce((a, b) => (simpler(b, a) ? b : a));
      const repeat = Math.min(...filling.taken.map((n, i) => (n > 0 ? Math.floor(remaining[i] / n) : Infinity)));
      route.path.push({ filling, repeat });
      route.boxes += repeat;
      route.effort += repeat * filling.effort;
      route.poses += repeat * filling.poses;
      route.gravity += repeat * filling.gravity;
      next = remaining.map((n, i) => n - filling.taken[i] * repeat);
    }
    return route;
  };

  /** Pieces that ended up in poorly filled boxes are worth more next time. */
  const learnFrom = ({ path }: Route): void => {
    const before = worth[2] ?? volumes;
    worth = worth.slice(0, 2).concat([volumes.map((volume, i) => {
      let weighed = 0;
      let count = 0;
      for (const { filling, repeat } of path) {
        weighed += (repeat * filling.taken[i] * volume) / load(filling.taken);
        count += repeat * filling.taken[i];
      }
      return (before[i] + weighed / count) / 2;
    })]);
  };

  /** As few boxes as possible. */
  const fewest = (): Route | null => {
    let route: Route | null = null;
    for (let round = 0; round < rounds; round++) {
      for (const values of worth) route = best(route, unroll(firstTries * 2 ** round, values));
      if (route === null || route.boxes === lowerBound || work.left <= 0) return route;
      if (!alone) learnFrom(route);
    }
    if (alone) return route;
    // Wide thin plates weigh little and come last, when nothing can carry them any more: one more round where the size of the base comes first.
    const bases = items.map(({ poses }) => Math.max(...poses.map(({ dx, dy }) => (dx / model.X) * (dy / model.Y))));
    worth = [bases];
    for (const values of [bases, volumes]) route = best(route, unroll(firstTries * 2 ** rounds, values));
    return route;
  };

  /** Same number of boxes, simpler to pack: loosens the boxes, then looks again at each kind of box on its own. */
  const simplify = (route: Route, tries: number): Route => {
    simplifying = true;
    work.left = SIMPLIFY_WORK;
    let simplest = route;
    for (const slack of alone ? [1] : [1, 0.75, 0.5, 0.25]) {
      simplest = best(simplest, unroll(tries / 2, volumes, simplest.boxes, slack)) as Route;
    }
    const path = simplest.path.map(({ filling, repeat }) => {
      const stage = stageFor(filling.taken);
      explore(stage, tries);
      const same = stage.fillings.filter((f) => f.taken.every((n, i) => n === filling.taken[i]));
      return { filling: same.reduce((a, b) => (simpler(b, a) ? b : a), filling), repeat };
    });
    return { ...simplest, path };
  };

  return { fewest, simplify };
};

/**
 * Packs the order in as few boxes as possible, then makes the plan as simple
 * as possible without adding a box. Returns null if it cannot use fewer than
 * `toBeat` boxes.
 */
export const search = (model: Model, effort: Effort, rules: Rules, toBeat = Infinity): SearchResult | null => {
  const lowerBound = minimumBoxes(model);
  let route: Route | null = null;
  let last: ReturnType<typeof packer> | null = null;
  for (const look of effort.looks) {
    last = packer(model, rules, look, lowerBound);
    route = best(route, last.fewest());
    if (route?.boxes === lowerBound) break;
  }
  if (route === null || last === null || route.boxes >= toBeat) return null;
  if (effort.simplify > 0) route = last.simplify(route, effort.simplify);
  return {
    boxes: route.boxes,
    lowerBound,
    path: route.path.map(({ filling, repeat }) => ({ blocks: filling.blocks, repeat })),
  };
};
