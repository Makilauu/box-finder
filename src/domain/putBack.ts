/**
 * The list with an item back at its place. `before`: the list just before it
 * left. It goes after those that came before it, or else ahead of those that
 * came after it: others may have come and gone since.
 */
export const putBack = <T extends { id: string }>(list: readonly T[], item: T, before: readonly { id: string }[]): T[] => {
  const at = before.findIndex(({ id }) => id === item.id);
  const earlier = new Set(before.slice(0, at).map(({ id }) => id));
  const later = new Set(before.slice(at + 1).map(({ id }) => id));
  const previous = list.reduce((last, { id }, i) => (earlier.has(id) ? i : last), -1);
  const next = list.findIndex(({ id }) => later.has(id));
  const place = previous >= 0 ? previous + 1 : next >= 0 ? next : list.length;
  return [...list.slice(0, place), item, ...list.slice(place)];
};
