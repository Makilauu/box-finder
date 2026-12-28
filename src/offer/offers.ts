// The offers already sent, kept in this browser: exactly what each client got.
import { newId } from '../domain/id.ts';
import { load, loadText, save, saveText } from '../domain/storage.ts';
import { addDays, today } from '../i18n/format.ts';
import { open } from '../links/envelope.ts';
import { type Offer, offerLink, readOffer } from '../links/offerLink.ts';
import { type Reply, readReply, replyLink } from '../links/replyLink.ts';

export const OFFERS_KEY = 'killian_offers';

export interface SavedOffer {
  id: string;
  /** When it was last sent, in milliseconds. */
  savedAt: number;
  offer: Offer;
  /** What comes after the # of the link. */
  link: string;
  /** The answer, once its link has been opened. */
  reply?: Reply;
}

const contentOf = (sealed: unknown): unknown => {
  const opened = typeof sealed === 'string' ? open(sealed) : { state: 'none' as const };
  return opened.state === 'ok' ? opened.content : null;
};

/** Offers from anywhere, checked one by one. What cannot be read is skipped. */
export const readOffers = (saved: unknown): SavedOffer[] =>
  (Array.isArray(saved) ? saved : []).flatMap((raw): SavedOffer[] => {
    if (typeof raw !== 'object' || raw === null) return [];
    const { id, savedAt, link, reply } = raw as Record<string, unknown>;
    const offer = readOffer(contentOf(link));
    if (!offer || typeof link !== 'string') return [];
    const answer = readReply(contentOf(reply));
    return [{
      id: typeof id === 'string' ? id : newId(),
      savedAt: typeof savedAt === 'number' && Number.isFinite(savedAt) ? savedAt : Date.parse(offer.date) || 0,
      offer, link, ...(answer ? { reply: answer } : {}),
    }];
  });

/** What is stored: the links only. Short, and impossible to disagree with what was sent. */
export const writeOffers = (offers: readonly SavedOffer[]) =>
  offers.map(({ id, savedAt, link, reply }) => ({ id, savedAt, link, ...(reply ? { reply: replyLink(reply) } : {}) }));

export const loadOffers = (): SavedOffer[] => readOffers(load(OFFERS_KEY));

/** false when the browser refused to save. */
export const saveOffers = (offers: readonly SavedOffer[]): boolean => save(OFFERS_KEY, writeOffers(offers));

/** Adds an offer, or finds it again: sending the same one by link and then by PDF makes one entry. The last sent comes first. */
export const rememberOffer = (offers: readonly SavedOffer[], offer: Offer, now = Date.now()): SavedOffer[] => {
  const link = offerLink(offer);
  const again = offers.find((saved) => saved.link === link);
  return [again ? { ...again, savedAt: now } : { id: newId(), savedAt: now, offer, link }, ...offers.filter((saved) => saved !== again)];
};

/** The last reference given, in any tab, whatever became of its offer: sent, deleted or never finished. */
const LAST_REFERENCE_KEY = 'killian_last_reference';
const GIVEN = /^(\d{6})-(\d{1,5})$/;

/** "261226-1": the day, then a number. Short to read on the phone, and never given twice. */
export const giveReference = (day: string, offers: readonly SavedOffer[]): string => {
  const start = day.slice(2).replaceAll('-', '');
  const known = [loadText(LAST_REFERENCE_KEY) ?? '', ...offers.map(({ offer }) => offer.reference)].map((reference) => {
    const [, itsDay, n] = GIVEN.exec(reference) ?? [];
    return itsDay === start ? Number(n) : 0;
  });
  const reference = `${start}-${known.reduce((most, n) => Math.max(most, n), 0) + 1}`;
  saveText(LAST_REFERENCE_KEY, reference);
  return reference;
};
export const isGiven = (reference: string): boolean => GIVEN.test(reference);

/** The offer already sent to someone else with this reference. */
export const otherWith = (reference: string, client: string, offers: readonly SavedOffer[]): Offer | undefined =>
  offers.find(({ offer }) => reference.trim() !== '' && offer.reference === reference.trim() && offer.client !== client.trim())?.offer;

/** The same offer has left again since, with something else in it. Without a reference, two offers are two offers. */
export const isReplaced = ({ offer, savedAt }: SavedOffer, offers: readonly SavedOffer[]): boolean =>
  offer.reference !== '' && offers.some((other) => other.savedAt > savedAt && other.offer.reference === offer.reference && other.offer.client === offer.client);

export type Difference =
  | { what: 'box' }
  | { what: 'price'; sent: number | null; received: number | null }
  | { what: 'currency' }
  | { what: 'vat' }
  /** Fewer boxes than it takes to pack everything, or more. */
  | { what: 'fewer' | 'more'; needed: number }
  | { what: 'client' }
  /** No date, or one from before the offer. */
  | { what: 'date' }
  /** The offer is over on the day the seller opens the answer. The day written in it comes from the client: it proves nothing. */
  | { what: 'ended' }
  /** See isReplaced(). */
  | { what: 'replaced' }
  /** Several offers without a reference match it as well: nobody can tell which one it answers. */
  | { what: 'several' };

export type Comparison = { state: 'unknown' } | { state: 'known'; saved: SavedOffer; differences: Difference[] };

const choiceOf = (offer: Offer, reply: Reply) =>
  offer.choices.find((choice) => choice.name === reply.name &&
    choice.length === reply.length && choice.width === reply.width && choice.height === reply.height);

/** What an answer says that the offer did not. Anyone can change a link: the seller must see it. */
export const differencesOf = (reply: Reply, offer: Offer): Difference[] => {
  const choice = choiceOf(offer, reply);
  if (!choice) return [{ what: 'box' }];
  const differences: Difference[] = [];
  if (choice.price !== reply.price) differences.push({ what: 'price', sent: choice.price, received: reply.price });
  if (offer.currency !== reply.currency) differences.push({ what: 'currency' });
  if (reply.price !== null && offer.vat !== reply.vat) differences.push({ what: 'vat' });
  const needed = choice.boxes * offer.order.shipments;
  if (reply.boxes !== needed) differences.push({ what: reply.boxes < needed ? 'fewer' : 'more', needed });
  if (offer.client !== reply.client) differences.push({ what: 'client' });
  // The client may live where it is still yesterday.
  if (reply.date < addDays(offer.date, -1)) differences.push({ what: 'date' });
  return differences;
};

/** Finds the offer an answer belongs to: by its reference, or by the client when it has none. `day`: the one on which the seller opens it. */
export const compareReply = (reply: Reply, offers: readonly SavedOffer[], day = today()): Comparison => {
  const same = offers.filter(({ offer }) => offer.reference === reply.reference && (reply.reference !== '' || offer.client === reply.client));
  // The same reference may have been sent twice, with corrected prices: the version that agrees best counts.
  const [best, second] = same.map((saved) => ({ saved, differences: differencesOf(reply, saved.offer) }))
    .sort((a, b) => a.differences.length - b.differences.length || b.saved.savedAt - a.saved.savedAt);
  if (!best) return { state: 'unknown' };
  const { saved, differences } = best;
  const isUnsure = reply.reference === '' && second?.differences.length === differences.length;
  const { validUntil } = saved.offer;
  if (validUntil && (day > validUntil || reply.date > validUntil)) differences.push({ what: 'ended' });
  if (isReplaced(saved, offers)) differences.push({ what: 'replaced' });
  if (isUnsure) differences.push({ what: 'several' });
  return { state: 'known', saved, differences };
};
