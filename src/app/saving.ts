// What the browser has refused to keep. Each thing is watched on its own: a
// small setting that goes through must not hide that the offers did not.
import { createStore, useStore } from './store.ts';

type Thing = 'settings' | 'boxes' | 'order' | 'offers';

const refused = createStore<{ things: readonly Thing[] }>({ things: [] });

/** Takes note of what happened when something was saved, and gives it back. */
export const noteSaved = (thing: Thing, saved: boolean): boolean => {
  const others = refused.get().things.filter((other) => other !== thing);
  refused.set({ things: saved ? others : [...others, thing] });
  return saved;
};

export const canSave = (): boolean => refused.get().things.length === 0;
/** false: the screens say that nothing stays. */
export const useCanSave = (): boolean => useStore(refused, canSave);
