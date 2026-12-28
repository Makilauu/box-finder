// What one can do with the boxes of the list. Everything can be undone: each
// action gives back the way, and what was added or chosen since stays.
import type { Backup } from '../domain/backup.ts';
import { addBoxes, exampleBoxes } from '../domain/boxes.ts';
import { putBack } from '../domain/putBack.ts';
import type { Settings } from '../domain/settings.ts';
import type { Box, Size } from '../domain/types.ts';
import { offerStore, setOffers } from './offerState.ts';
import { appStore, setBoxes, updateSettings, useApp } from './state.ts';
import { createStore, useStore } from './store.ts';

type Undo = () => void;

export const countExamples = (boxes: readonly Box[]): number => boxes.filter((box) => box.isExample).length;

/** Adds or replaces boxes of the user's own. The examples, if they were still there, leave. */
export const putBoxes = (added: readonly Box[]): Undo => {
  const { boxes: before } = appStore.get();
  setBoxes(addBoxes(before, added));
  return () => {
    const touched = new Set(added.map(({ id }) => id));
    const old = new Map(before.map((box) => [box.id, box]));
    const now = appStore.get().boxes.flatMap((box) => (touched.has(box.id) ? old.get(box.id) ?? [] : box));
    setBoxes(now.length === 0 && countExamples(before) > 0 ? before : now);
  };
};

/** Puts settings back, except those somebody has changed since. `put`: what had taken their place. */
const putSettingsBack = (before: Partial<Settings>, put: Partial<Settings>): void => {
  const now = appStore.get().settings;
  const untouched = (Object.keys(before) as (keyof Settings)[]).filter((name) => now[name] === put[name]);
  updateSettings(Object.fromEntries(untouched.map((name) => [name, before[name]])));
};

/** The boxes of a file. The prices of the whole list are then in the money of the file. */
export const importBoxes = (added: readonly Box[], money: Pick<Settings, 'currency' | 'vat'>): Undo => {
  const { currency, vat } = appStore.get().settings;
  const putBoxesBack = putBoxes(added);
  updateSettings(money);
  return () => {
    putBoxesBack();
    putSettingsBack({ currency, vat }, money);
  };
};

/** A price or a switch, from the list. An example stays an example. */
export const changeBox = (id: string, changes: Partial<Pick<Box, 'price' | 'visible'>>): void =>
  setBoxes(appStore.get().boxes.map((box) => (box.id === id ? { ...box, ...changes } : box)));

/** A box that comes back finds its own place. Of several, take back the last one first. */
export const removeBox = (id: string): Undo => {
  const { boxes } = appStore.get();
  const box = boxes.find((other) => other.id === id);
  if (!box) return () => {};
  setBoxes(boxes.filter((other) => other.id !== id));
  return () => {
    const now = appStore.get().boxes;
    if (!now.some((other) => other.id === id)) setBoxes(putBack(now, box, boxes));
  };
};

export const bringExamplesBack = (): void => setBoxes(exampleBoxes(appStore.get().settings.unit));

/** What was neither in the file nor there before it. */
const since = <T extends { id: string }>(now: readonly T[], put: readonly T[], before: readonly T[]): T[] =>
  now.filter(({ id }) => ![...put, ...before].some((other) => other.id === id));

/** Puts everything a saved file holds in the place of what is here. The language and the unit stay those of the screen. */
export const restoreBackup = ({ boxes, offers, settings }: Backup): Undo => {
  const { settings: { unit, language, ...before }, boxes: boxesBefore } = appStore.get();
  const { offers: offersBefore } = offerStore.get();
  const boxesPut = boxes.length > 0 ? boxes : exampleBoxes(unit);
  updateSettings({ ...settings, unit, language });
  setOffers(offers);
  setBoxes(boxesPut);
  return () => {
    const newBoxes = since(appStore.get().boxes, boxesPut, boxesBefore);
    putSettingsBack(before, settings);
    setOffers([...since(offerStore.get().offers, offers, offersBefore), ...offersBefore]);
    setBoxes(newBoxes.length > 0 ? addBoxes(boxesBefore, newBoxes) : boxesBefore);
  };
};

/** A size to start a new box from: the one that was missing for an order. It leaves with the search that had found no box. */
const suggestion = createStore<{ size: Size | null; search?: string }>({ size: null });
export const suggestBox = (size: Size | null): void => suggestion.set({ size, search: appStore.get().search?.key });
export const useSuggestion = (): Size | null => {
  const { size, search } = useStore(suggestion, (state) => state);
  const now = useApp((state) => state.search?.key);
  return now !== undefined && now === search ? size : null;
};
