/** A point or a direction in the scene: x to the right along the box, y upwards, z towards its front. */
export type Triple = readonly [number, number, number];

export const dot = (a: Triple, b: Triple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** From a to b as `share` goes from 0 to 1. */
export const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
/** 0 below `low`, 1 above `high`, and a gentle slope in between. */
export const smooth = (low: number, high: number, value: number): number => {
  const share = clamp((value - low) / (high - low), 0, 1);
  return share * share * (3 - 2 * share);
};
