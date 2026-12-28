// The offer being written: what the seller types, and the offer it makes.
import type { Settings } from '../domain/settings.ts';
import { type BoxResult, CURRENCIES, type Currency, type Language, type LengthUnit, type Search, UNITS, type Vat } from '../domain/types.ts';
import { addDays } from '../i18n/format.ts';
import { MAX_CHOICES, type Offer } from '../links/offerLink.ts';
import { readPrice, typedPrice } from './money.ts';
import { isGiven } from './offers.ts';

export interface OfferForm {
  /** The search it was started from. Another search gives other boxes: see startForm(). */
  searchKey: string;
  /** Ids of the boxes offered. */
  offered: string[];
  /** Ids of those the app had proposed. The difference is what the seller has added or taken off. */
  proposed: string[];
  /** Prices typed for this offer only, by box id, as text. The others come from My boxes. */
  prices: Record<string, string>;
  reference: string;
  /** The seller has typed the reference: the app does not change it any more. */
  ownReference: boolean;
  client: string;
  note: string;
  /** ISO day, empty for no end. Only once the seller has chosen: see endOf(). */
  validUntil?: string;
  language: Language;
  /** Chosen for this offer only. Without them, those of the settings. */
  currency?: Currency;
  vat?: Vat;
  unit?: LengthUnit;
}

/** How many boxes are offered from the start, and for how many days. */
const OFFERED = 3;
const VALID_DAYS = 30;

/**
 * The boxes in the order that makes a real choice: first the best one for each
 * number of boxes (one large, two medium, three small), then all the others.
 */
export const forChoice = (results: readonly BoxResult[]): BoxResult[] => {
  const isBest = (result: BoxResult) => results.find(({ boxes }) => boxes === result.boxes) === result;
  return [...results.filter(isBest), ...results.filter((result) => !isBest(result))];
};

/** The boxes to offer from the start, `wanted` among them. For the client of `previous`, what the seller has added or taken off stays so. */
const propose = (search: Search, previous?: OfferForm | null, wanted?: string | null): Pick<OfferForm, 'offered' | 'proposed'> => {
  const works = forChoice(search.results).map(({ box }) => box.id);
  const best = works.slice(0, OFFERED);
  const ask = (ids: string[]) => (wanted && works.includes(wanted) && !ids.includes(wanted) ? [wanted, ...ids] : ids);
  if (!previous) return { offered: ask(best).slice(0, OFFERED), proposed: best };
  const ids = [...new Set([...works, ...previous.offered, ...previous.proposed])];
  const isIn = (list: readonly string[]) => (id: string) =>
    (previous.offered.includes(id) === previous.proposed.includes(id) ? best.includes(id) : list.includes(id));
  return { offered: ask(ids.filter(isIn(previous.offered))), proposed: ids.filter(isIn(previous.proposed)) };
};

/** `previous`: the form of the same client, when only the order was corrected. All that was typed for the client stays, prices included. */
export const startForm = (search: Search, settings: Settings, reference: string, previous?: OfferForm | null, wanted?: string | null): OfferForm => ({
  prices: {}, reference, ownReference: false, client: '', note: '', language: settings.language,
  ...previous,
  ...propose(search, previous, wanted),
  searchKey: search.key,
});

/** The price in the field: typed for this offer, or the one of My boxes. */
export const priceText = (form: OfferForm, { box }: BoxResult, settings: Settings): string =>
  (Object.hasOwn(form.prices, box.id) ? form.prices[box.id] : typedPrice(box.price, termsOf(form, settings).currency, settings.language));

export type FormProblem =
  | { what: 'nothing' }
  | { what: 'tooMany'; most: number }
  | { what: 'price'; box: string }
  | { what: 'email' }
  | { what: 'date' };

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** The money and the unit of an offer: its own, or those of the settings. */
export const termsOf = ({ currency, vat, unit }: OfferForm, settings: Settings): Pick<Settings, 'currency' | 'vat' | 'unit'> =>
  ({ currency: currency ?? settings.currency, vat: vat ?? settings.vat, unit: unit ?? settings.unit });

/** The last day of an offer that leaves on `day`: the one that was chosen, or 30 days later. */
export const endOf = ({ validUntil }: OfferForm, day: string): string => validUntil ?? addDays(day, VALID_DAYS);

/** The boxes offered, best first. */
export const offeredIn = (form: OfferForm, search: Search): BoxResult[] => search.results.filter(({ box }) => form.offered.includes(box.id));

/** The offer as the client will get it. With problems it is only good for the preview. */
export const buildOffer = (form: OfferForm, search: Search, settings: Settings, day: string): { offer: Offer; problems: FormProblem[] } => {
  const problems: FormProblem[] = [];
  const terms = termsOf(form, settings);
  const offered = offeredIn(form, search);
  if (offered.length === 0) problems.push({ what: 'nothing' });
  if (offered.length > MAX_CHOICES) problems.push({ what: 'tooMany', most: MAX_CHOICES });
  const choices = offered.slice(0, MAX_CHOICES).map((result) => {
    const typed = readPrice(priceText(form, result, settings), terms.currency);
    if (typed.state === 'wrong') problems.push({ what: 'price', box: result.box.id });
    return { ...result.size, name: result.box.name.trim(), boxes: result.boxes, fill: result.fill, price: typed.state === 'ok' ? typed.price : null };
  });
  const email = settings.email.trim();
  if (email && !EMAIL.test(email)) problems.push({ what: 'email' });
  const validUntil = endOf(form, day);
  if (validUntil && validUntil < day) problems.push({ what: 'date' });
  return {
    offer: {
      ...terms, reference: form.reference.trim(), date: day, validUntil, language: form.language,
      company: settings.company.trim(), email, client: form.client.trim(), note: form.note.trim(), margin: search.margin, order: search.order, choices,
    },
    problems,
  };
};

/** Puts a saved offer back in the form, on the boxes that still exist. `missing` counts the others. */
export const reopenForm = (offer: Offer, search: Search, language: Language): { form: OfferForm; missing: number } => {
  const found = offer.choices.map((choice) => search.results.find(({ box, size }) =>
    size.length === choice.length && size.width === choice.width && size.height === choice.height && box.name.trim() === choice.name));
  const known = found.flatMap((result, i) => (result ? [{ id: result.box.id, price: offer.choices[i].price }] : []));
  const offered = known.map(({ id }) => id);
  return {
    form: {
      searchKey: search.key,
      offered,
      proposed: search.results.map(({ box }) => box.id).filter((id) => !offered.includes(id)), // all of it was decided by hand
      prices: Object.fromEntries(known.map(({ id, price }) => [id, typedPrice(price, offer.currency, language)])),
      reference: offer.reference, ownReference: !isGiven(offer.reference), client: offer.client, note: offer.note,
      // The 30 days start again with the new version. An end that was chosen stays.
      ...(offer.validUntil === addDays(offer.date, VALID_DAYS) ? {} : { validUntil: offer.validUntil }),
      language: offer.language, currency: offer.currency, vat: offer.vat, unit: offer.unit,
    },
    missing: found.filter((result) => !result).length,
  };
};

const isText = (value: unknown): value is string => typeof value === 'string';
const isList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

/** A form saved before the page was reloaded, checked field by field. */
export const readForm = (raw: unknown): OfferForm | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { searchKey, offered, proposed, prices, reference, ownReference, client, note, validUntil, language, currency, vat, unit } = raw as Record<string, unknown>;
  if (!isText(searchKey) || !isText(reference) || !isText(client) || !isText(note) || !isList(offered) || !isList(proposed)) return null;
  const typed = Object.entries(typeof prices === 'object' && prices !== null ? prices : {}).filter((entry): entry is [string, string] => isText(entry[1]));
  const ownCurrency = CURRENCIES.find((known) => known === currency);
  const ownUnit = UNITS.find((known) => known === unit);
  return {
    searchKey, offered, proposed, prices: Object.fromEntries(typed), reference, ownReference: ownReference === true, client, note,
    ...(isText(validUntil) ? { validUntil } : {}),
    language: language === 'fr' ? 'fr' : 'en',
    ...(ownCurrency ? { currency: ownCurrency } : {}),
    ...(vat === 'included' || vat === 'excluded' ? { vat } : {}),
    ...(ownUnit ? { unit: ownUnit } : {}),
  };
};
