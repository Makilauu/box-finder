// Everything the seller's screens share, and the actions that change it.
import { BOXES_KEY, boxesInUse, exampleBoxes, loadBoxes, saveBoxes } from '../domain/boxes.ts';
import { checkDraft, convertDraft, emptyDraft, exampleDraft, loadDraft, type Problem, saveDraft, translateExample } from '../domain/order.ts';
import { searchBoxes, searchKey } from '../domain/search.ts';
import { loadSettings, saveSettings, type Settings, SETTINGS_KEY } from '../domain/settings.ts';
import { newId } from '../domain/id.ts';
import { load, onOtherTab, save } from '../domain/storage.ts';
import { type Box, type OrderDraft, type PackingPlan, type Search, SIDES } from '../domain/types.ts';
import { stopSearch, Superseded } from '../packing/client.ts';
import { noteSaved } from './saving.ts';
import { createStore, useStore } from './store.ts';

export interface AppState {
  settings: Settings;
  boxes: Box[];
  draft: OrderDraft;
  /** The last answer. It may be out of date: see isOutOfDate(). */
  search: Search | null;
  searching: boolean;
  /** The engine failed on the last search. */
  failed: boolean;
  /** What was wrong with the order at the last search, wherever it was asked for: the Order screen says it. */
  problems: Problem[];
  /** Position in search.results of the box being looked at. */
  chosen: number;
  /** After the page was reloaded: id of the box looked at before, until resume() has worked out its answer again. */
  lookedAt: string | null;
  /** Id of the box whose "Send to a client" was pressed: the offer must have it. */
  toOffer: string | null;
  /** Another one with each new order: nothing written for the last client goes to the next. */
  orderId: string;
}

/** What a page reloaded in the same tab needs to find its place again. The order itself is saved by saveDraft(). */
const TAB_KEY = 'killian_tab';

const start = (): AppState => {
  const settings = loadSettings();
  const draft = loadDraft(settings.unit);
  const { orderId, lookedAt } = (load(TAB_KEY, 'session') ?? {}) as Record<string, unknown>;
  return {
    settings,
    boxes: loadBoxes(settings.unit),
    draft: translateExample(convertDraft(draft, settings.unit, settings.language), settings.language),
    search: null,
    searching: false,
    failed: false,
    problems: [],
    chosen: 0,
    lookedAt: typeof lookedAt === 'string' ? lookedAt : null,
    toOffer: null,
    orderId: typeof orderId === 'string' ? orderId : newId(),
  };
};

export const appStore = createStore<AppState>(start());
export const useApp = <S>(select: (state: AppState) => S): S => useStore(appStore, select);

/** Id of the box one looks at. Empty when no box works, null when there is no answer. */
export const boxLookedAt = ({ search, chosen, lookedAt }: AppState): string | null => (search ? search.results[chosen]?.box.id ?? '' : lookedAt);

let place = '';
appStore.subscribe(() => {
  const state = appStore.get();
  const now = { orderId: state.orderId, lookedAt: boxLookedAt(state) };
  if (state.searching || JSON.stringify(now) === place) return;
  place = JSON.stringify(now);
  save(TAB_KEY, now, 'session');
});

/** For tests: starts again from what the browser has saved, as a reload does. */
export const restart = (): void => appStore.set(start());

/** A product that gets another name has it in the answer too: the box is the same. */
const followNames = (search: Search, draft: OrderDraft): Search => {
  const { order } = checkDraft(draft);
  const { products } = search.order;
  const renamed = order?.products.length === products.length && order.products.some(({ name }, i) => name !== products[i].name) &&
    order.products.every((product, i) => SIDES.every((side) => product[side] === products[i][side]));
  return renamed ? { ...search, order: { ...search.order, products: products.map((product, i) => ({ ...product, name: order.products[i].name })) } } : search;
};

/** Saves the order and shows it, in one go with what changes at the same time. */
const keepDraft = (draft: OrderDraft, others: Partial<AppState> = {}): void => {
  noteSaved('order', saveDraft(draft));
  appStore.set(({ search }) => ({ draft, search: search && followNames(search, draft), ...others }));
};

export const updateSettings = (changes: Partial<Settings>): void => {
  const { settings: before, draft, boxes } = appStore.get();
  const settings = { ...before, ...changes };
  const { unit, language } = settings;
  noteSaved('settings', saveSettings(changes));
  if (unit !== before.unit) {
    // The examples come in round sizes in every unit: no need to convert them.
    const converted = convertDraft(draft.isExample ? exampleDraft(unit) : draft, unit, language);
    const changed = boxes.some((box) => !box.isExample || box.price !== exampleBoxes(before.unit).find((other) => other.id === box.id)?.price);
    keepDraft(translateExample(converted, language), { settings, ...(changed ? {} : { boxes: exampleBoxes(unit) }) });
  } else if (language !== before.language && draft.isExample) {
    keepDraft(translateExample(draft, language), { settings });
  } else {
    appStore.set({ settings });
  }
};

/** The references and the prices of an answer are those of My boxes. Its sizes are not: with another size, the answer is out of date. */
const followBoxes = (search: Search, boxes: readonly Box[]): Search => {
  const known = new Map(boxes.map((box) => [box.id, box]));
  return { ...search, results: search.results.map((result) => ({ ...result, box: known.get(result.box.id) ?? result.box })) };
};
const showBoxes = (boxes: Box[]): void => appStore.set(({ search }) => ({ boxes, search: search && followBoxes(search, boxes) }));

export const setBoxes = (boxes: Box[]): void => {
  noteSaved('boxes', saveBoxes(boxes));
  showBoxes(boxes);
};

/** An order that is changed is the user's own. */
export const setDraft = (draft: OrderDraft): void => {
  const { isExample: _, ...own } = draft;
  keepDraft(draft === appStore.get().draft ? draft : own);
};

/** The gap at the walls: that of the order when it has its own, or the usual one. */
export const gapOf = ({ draft, settings }: Pick<AppState, 'draft' | 'settings'>): number => draft.margin ?? settings.margin;

/** Typed by hand, a gap becomes the usual one: the orders to come have it too. That of an offer opened again stays its own. */
export const setGap = (margin: number): void => {
  const { draft } = appStore.get();
  if (draft.margin === undefined) updateSettings({ margin });
  else setDraft({ ...draft, margin });
};

let lastSearch = 0;
/** What an order starts with. A search still running for another one must not answer it. */
const unanswered = (): Pick<AppState, 'search' | 'searching' | 'failed' | 'problems' | 'chosen' | 'lookedAt' | 'toOffer'> => {
  lastSearch++;
  stopSearch();
  return { search: null, searching: false, failed: false, problems: [], chosen: 0, lookedAt: null, toOffer: null };
};

/** Another client: nothing of the previous one stays. */
export const startOrder = (draft: OrderDraft): void => keepDraft(draft, { ...unanswered(), orderId: newId() });
export const newOrder = (): void => startOrder(emptyDraft(appStore.get().settings.unit));

/** The ready-made order again, for someone who has emptied it and wants to see how it works. */
export const showExample = (): void => {
  const { unit, language } = appStore.get().settings;
  startOrder(translateExample(exampleDraft(unit), language));
};

/** Goes back to the order of another moment, with its answer and what was written for its client. */
export const bringBack = ({ draft, search, chosen, lookedAt, orderId }: Pick<AppState, 'draft' | 'search' | 'chosen' | 'lookedAt' | 'orderId'>): void => {
  // The unit, the language and the boxes may have changed meanwhile.
  const { settings: { unit, language }, boxes } = appStore.get();
  keepDraft(translateExample(convertDraft(draft, unit, language), language), {
    ...unanswered(), search: search && followBoxes(search, boxes), chosen, lookedAt, orderId,
  });
};

export const chooseBox = (chosen: number): void => appStore.set({ chosen });
export const askToOffer = (box: string): void => appStore.set({ toOffer: box });

/**
 * The search takes a quick look at the boxes far down the list, and may count
 * one box too many. When the detailed plan of a box does better, its number
 * replaces the other everywhere. The order of the list does not move.
 */
export const keepBetterCount = (search: Search, boxId: string, plan: PackingPlan): void =>
  appStore.set((state) => {
    if (state.search?.key !== search.key) return {};
    const results = state.search.results.map((result) =>
      (result.box.id === boxId && plan.boxes < result.boxes ? { ...result, boxes: plan.boxes, fill: plan.fill } : result));
    return results.some((result, i) => result !== state.search?.results[i]) ? { search: { ...state.search, results } } : {};
  });

/** Is the answer on the screen still the answer to the order, the gap and the boxes of now? */
export const isOutOfDate = (state: AppState): boolean => {
  const { search, draft, boxes } = state;
  if (!search) return false;
  const { order } = checkDraft(draft);
  return order === null || searchKey(order, boxesInUse(boxes), gapOf(state)) !== search.key;
};

/**
 * Looks for the boxes. Gives back what is wrong with the order, or an empty
 * list once the answer is there. Also empty when the search was stopped: the
 * answer from before, if any, stays. `on`: id of the box to look at, if it works.
 */
export const findBoxes = async (on: string | null = null): Promise<Problem[]> => {
  const { draft, boxes } = appStore.get();
  const gap = gapOf(appStore.get());
  const { order, problems } = checkDraft(draft);
  appStore.set({ problems });
  if (order === null) return problems;
  const mine = ++lastSearch;
  appStore.set({ searching: true, failed: false });
  try {
    const answer = await searchBoxes(order, boxesInUse(boxes), gap);
    if (mine !== lastSearch) return [];
    const search = followBoxes(answer, appStore.get().boxes); // a price may have changed meanwhile
    appStore.set({ search, chosen: Math.max(0, search.results.findIndex(({ box }) => box.id === on)), searching: false });
  } catch (error) {
    // Replaced by a newer search, or by another order: not its business any more. Stopped or broken: back to rest.
    if (mine === lastSearch) appStore.set({ searching: false, failed: !(error instanceof Superseded) });
  }
  return [];
};

/** After a reload the order is still there: its answer is worked out again, on the same box. */
export const resume = (): void => {
  const { search, searching, lookedAt } = appStore.get();
  if (!search && !searching && lookedAt !== null) void findBoxes(lookedAt);
};

/**
 * Keeps in every tab the same boxes, the same money and the same sender. The
 * order is left alone, each tab has its own, and so are the language, the unit
 * and the gap: they belong to what is on the screen.
 */
export const followOtherTabs = (): (() => void) => {
  const stops = [
    onOtherTab(BOXES_KEY, () => showBoxes(loadBoxes(appStore.get().settings.unit))),
    onOtherTab(SETTINGS_KEY, () => {
      const { currency, vat, company, email } = loadSettings();
      appStore.set(({ settings }) => ({ settings: { ...settings, currency, vat, company, email } }));
    }),
  ];
  return () => stops.forEach((stop) => stop());
};
