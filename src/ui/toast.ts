import { createStore, useStore } from '../app/store.ts';

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

const store = createStore<{ toasts: Toast[] }>({ toasts: [] });
const STAYS = 8000;
let lastId = 0;

export const useToasts = (): Toast[] => useStore(store, (state) => state.toasts);

/** false when the message had already left. */
export const dismiss = (id: number): boolean => {
  const { toasts } = store.get();
  const others = toasts.filter((toast) => toast.id !== id);
  store.set({ toasts: others });
  return others.length < toasts.length;
};

/** A message at the edge of the screen, read out by screen readers. With an action, it is the way to undo. Gives back the way to take it away. */
export const notify = (text: string, action?: Toast['action']): (() => boolean) => {
  const id = ++lastId;
  store.set(({ toasts }) => ({ toasts: [...toasts.slice(-2), { id, text, action }] }));
  setTimeout(() => dismiss(id), action ? STAYS * 1.5 : STAYS);
  return () => dismiss(id);
};
