// The offer being written and the offers already sent.
import { checkDraft, convertDraft, draftOf, isBlank, readDraft, sameOrder } from '../domain/order.ts';
import { load, onOtherTab, saveText } from '../domain/storage.ts';
import type { OrderDraft } from '../domain/types.ts';
import { today } from '../i18n/format.ts';
import { type Offer, offerLink } from '../links/offerLink.ts';
import type { Reply } from '../links/replyLink.ts';
import { buildOffer, type OfferForm, readForm, reopenForm, startForm } from '../offer/form.ts';
import { giveReference, loadOffers, OFFERS_KEY, otherWith, rememberOffer, type SavedOffer, saveOffers } from '../offer/offers.ts';
import { noteSaved } from './saving.ts';
import { appStore, boxLookedAt, bringBack, findBoxes, startOrder } from './state.ts';
import { createStore, useStore } from './store.ts';

/** Where one was: an order as it was typed, the box one looked at, and the offer written for it. */
interface Place {
  draft: OrderDraft;
  orderId: string;
  lookedAt: string | null;
  form: OfferForm | null;
}

interface OfferState {
  form: OfferForm | null;
  /** The order the form was written for: see orderId in state.ts. */
  orderId: string;
  offers: SavedOffer[];
  /** The order that was being typed when an old offer took its place. The Order screen has the way back to it, as long as that offer, `orderId`, is there. */
  aside: { orderId: string; place: Place } | null;
}

/** The offer being written and the order put aside survive a reload, each tab with its own. */
const FORM_KEY = 'killian_open_offer';

const fieldsOf = (raw: unknown): Record<string, unknown> => (typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {});

const readAside = (raw: unknown): OfferState['aside'] => {
  const { orderId, place } = fieldsOf(raw);
  const { draft, orderId: typedId, lookedAt, form } = fieldsOf(place);
  const typed = readDraft(draft);
  if (!typed || typeof orderId !== 'string' || typeof typedId !== 'string') return null;
  return { orderId, place: { draft: typed, orderId: typedId, lookedAt: typeof lookedAt === 'string' ? lookedAt : null, form: readForm(form) } };
};

const start = (): OfferState => {
  const { form, orderId, aside } = fieldsOf(load(FORM_KEY, 'session'));
  return { form: readForm(form), orderId: typeof orderId === 'string' ? orderId : '', offers: loadOffers(), aside: readAside(aside) };
};

export const offerStore = createStore<OfferState>(start());
export const useOffers = <S>(select: (state: OfferState) => S): S => useStore(offerStore, select);

let written = '';
offerStore.subscribe(() => {
  const { form, orderId, aside } = offerStore.get();
  const now = JSON.stringify({ form, orderId, aside });
  if (now === written) return;
  written = now;
  saveText(FORM_KEY, now, 'session');
});

/** For tests: starts again from what the browser has saved, as a reload does. */
export const restartOffers = (): void => offerStore.set(start());

/** Two clients never get the same reference: one given by the app and sent to someone else since is replaced. */
const withOwnReference = (form: OfferForm, offers: readonly SavedOffer[]): OfferForm =>
  (form.ownReference || !otherWith(form.reference, form.client, offers) ? form : { ...form, reference: giveReference(today(), offers) });

const showOffers = (offers: SavedOffer[]): void => offerStore.set(({ form }) => ({ offers, form: form && withOwnReference(form, offers) }));

// The list is saved whole: a tab that missed an offer sent from another one would erase it.
onOtherTab(OFFERS_KEY, () => showOffers(loadOffers()));

/** false when the browser refused to keep them. */
export const setOffers = (offers: SavedOffer[]): boolean => {
  showOffers(offers);
  return noteSaved('offers', saveOffers(offers));
};

/** Makes sure that the form belongs to the boxes on the screen, and has the one that was asked for. */
export const readyForm = (): void => {
  const { search, settings, orderId, toOffer } = appStore.get();
  const { form, orderId: writtenFor, offers } = offerStore.get();
  if (!search) return;
  const mine = writtenFor === orderId ? form : null;
  const ready = mine?.searchKey === search.key ? mine : startForm(search, settings, mine?.reference ?? giveReference(today(), offers), mine, toOffer);
  const complete = !toOffer || ready.offered.includes(toOffer);
  offerStore.set({ form: complete ? ready : { ...ready, offered: [...ready.offered, toOffer] }, orderId });
  if (toOffer) appStore.set({ toOffer: null });
};

export const changeForm = (changes: Partial<OfferForm>): void =>
  offerStore.set(({ form, offers }) => ({ form: form && withOwnReference({ ...form, ...changes }, offers) }));

/** Called when an offer leaves the app, whatever the way. false when the browser refused to keep it. */
export const keepOffer = (offer: Offer): boolean => setOffers(rememberOffer(offerStore.get().offers, offer));

const newestFirst = (offers: SavedOffer[]): SavedOffer[] => offers.sort((a, b) => b.savedAt - a.savedAt);

/** Takes an offer off the list, and gives back the way to undo it. */
export const removeOffer = (id: string): (() => void) => {
  const { offers } = offerStore.get();
  const removed = offers.filter((saved) => saved.id === id);
  setOffers(offers.filter((saved) => saved.id !== id));
  return () => void setOffers(newestFirst([...offerStore.get().offers.filter((saved) => saved.id !== id), ...removed]));
};

export const attachReply = (id: string, reply: Reply): void =>
  void setOffers(offerStore.get().offers.map((saved) => (saved.id === id ? { ...saved, reply } : saved)));

/** Has an offer been written for the order on the screen? */
export const hasForm = ({ form, orderId }: OfferState): boolean => form !== null && orderId === appStore.get().orderId;

/** Remembers the order on the screen, its answer and the offer written for it. Gives back the way to them. */
export const keepPlace = (): (() => void) => {
  const app = appStore.get();
  const { form, orderId, aside } = offerStore.get();
  return () => {
    bringBack(app);
    offerStore.set({ form, orderId, aside });
  };
};

/** What would be lost when an old offer takes the place of the order on the screen. Nothing when it is the example, or that very offer. */
const typedBefore = (offer: Offer): Place | null => {
  const app = appStore.get();
  const { draft, orderId, search, settings } = app;
  const offers = offerStore.get();
  // From one old offer to the next, the way back is still to the order that was typed.
  if (offers.aside?.orderId === orderId) return offers.aside.place;
  const form = hasForm(offers) ? offers.form : null;
  // Another name or another price, typed since and not sent, is something to lose.
  const isSent = !form || (search !== null && offerLink(buildOffer(form, search, settings, offer.date).offer) === offerLink(offer));
  const { order } = checkDraft(draft);
  if (draft.isExample || draft.lines.every(isBlank) || (isSent && order && sameOrder(order, offer.order))) return null;
  return { draft, orderId, lookedAt: boxLookedAt(app), form };
};

/** From an old offer back to the order that was being typed. */
export const returnToTyped = (): void => {
  const { aside } = offerStore.get();
  if (!aside) return;
  const { form, ...place } = aside.place;
  bringBack({ ...place, search: null, chosen: 0 });
  offerStore.set({ form, orderId: place.orderId, aside: null });
};

/**
 * Opens a sent offer again to change it: its order, its boxes and its prices.
 * Says how many of its boxes are not in use any more, and gives back the way
 * to the order that was on the screen. 'failed' when the calculation stopped:
 * the screen is then as it was. null when one has gone on to something else.
 */
export const reopenOffer = async ({ offer }: SavedOffer): Promise<{ missing: number; undo: () => void } | 'failed' | null> => {
  const undo = keepPlace();
  const place = typedBefore(offer);
  const { unit, language } = appStore.get().settings;
  startOrder(convertDraft(draftOf(offer.order, offer.unit, offer.margin), unit, language));
  const { orderId } = appStore.get();
  offerStore.set({ form: null, orderId, aside: place && { orderId, place } });
  await findBoxes();
  const { search, failed, orderId: now } = appStore.get();
  if (now !== orderId) return null;
  if (!search) {
    undo();
    return failed ? 'failed' : null;
  }
  const { form, missing } = reopenForm(offer, search, language);
  offerStore.set({ form });
  // Too late once another order is there: what was typed in it since must stay.
  return { missing, undo: () => (appStore.get().orderId === orderId ? undo() : undefined) };
};
