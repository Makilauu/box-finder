import { type Block, blockCount, type Model, type Pose } from './model.ts';
import type { PackedBox, PackingStep, PlacedItem } from './types.ts';

// A step = same product, same level, same side up: identical pieces of a level
// go in together, even when some of them are turned a quarter turn. Manners are
// unique across the order, so (level, manner) names a step.
export const stepKey = (z: number, manner: number): number => z * 65536 + manner;

const poseOf = ({ item, pose }: Block, model: Model): Pose => model.items[item].poses.find(({ id }) => id === pose) as Pose;

/** How tiring a box is to pack, in half steps. Turning pieces over is worth it only when it saves more steps than it costs. */
export const effortOf = (blocks: readonly Block[], model: Model): number => {
  const steps = new Map<number, number>();
  for (const b of blocks) {
    const { effort } = poseOf(b, model);
    for (let k = 0; k < b.nz; k++) steps.set(stepKey(b.z1 + k * b.dz, b.manner), effort);
  }
  return [...steps.values()].reduce((sum, effort) => sum + effort, 0);
};

export const countPoses = (blocks: readonly Block[]): number => new Set(blocks.map((b) => b.pose)).size;

/** Mean height of the volume: the lower, the better the big pieces sit at the bottom. */
export const gravity = (blocks: readonly Block[], model: Model): number =>
  blocks.reduce((sum, b) => sum + blockCount(b) * model.items[b.item].volume * (b.z1 + b.z2), 0);

/** Beyond this, pieces are too small to be drawn one by one. */
const MAX_DRAWN = 5_000;

/**
 * Turns blocks into pieces and steps. Steps go from the bottom up, then from
 * the back to the front, then from left to right: a piece always lands on
 * pieces of an earlier step, and is always lowered from above.
 */
export const toPackedBox = (blocks: readonly Block[], model: Model, margin: number, repeat: number): PackedBox => {
  const count = blocks.reduce((sum, b) => sum + blockCount(b), 0);
  const drawn = count <= MAX_DRAWN;
  interface Group { block: Block; z: number; x: number; y: number; count: number; pieces: PlacedItem[] }
  const groups = new Map<number, Group>();
  for (const b of blocks) {
    for (let k = 0; k < b.nz; k++) {
      const z = b.z1 + k * b.dz;
      const key = stepKey(z, b.manner);
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { block: b, z, x: b.x1, y: b.y1, count: 0, pieces: [] }));
      if (b.y1 < group.y || (b.y1 === group.y && b.x1 < group.x)) {
        group.x = b.x1;
        group.y = b.y1;
      }
      group.count += b.nx * b.ny;
      for (let n = 0; drawn && n < b.nx * b.ny; n++) {
        group.pieces.push({
          product: b.item,
          x: b.x1 + (n % b.nx) * b.dx + margin,
          y: b.y1 + Math.floor(n / b.nx) * b.dy + margin,
          z: z + margin,
          length: b.dx,
          width: b.dy,
          height: b.dz,
        });
      }
    }
  }
  const ordered = Array.from(groups.values()).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  const levels = new Map(Array.from(new Set(ordered.map((group) => group.z)), (z, i) => [z, i + 1]));
  const items: PlacedItem[] = [];
  const steps: PackingStep[] = ordered.map(({ block, z, count: pieces, pieces: placed }) => ({
    product: block.item,
    level: levels.get(z) as number,
    vertical: poseOf(block, model).vertical,
    count: pieces,
    items: placed.sort((a, b) => a.y - b.y || a.x - b.x).map((piece) => items.push(piece) - 1),
  }));
  return { repeat, count, steps, items };
};
