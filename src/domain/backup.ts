// The boxes, the offers and the settings in one file. The only way to move them
// to another computer, or to get them back after the browser was cleaned.
import { readOffers, type SavedOffer, writeOffers } from '../offer/offers.ts';
import { readBoxes } from './boxes.ts';
import { readSettings, type Settings } from './settings.ts';
import type { Box } from './types.ts';

const APP = 'box-finder';

export interface Backup {
  /** ISO day the file was made. */
  day: string;
  boxes: Box[];
  offers: SavedOffer[];
  settings: Settings;
}

/** The content of the file. The examples stay out: they come with the app. */
export const writeBackup = ({ day, boxes, offers, settings }: Backup): string =>
  JSON.stringify({ app: APP, version: 2, day, boxes: boxes.filter((box) => !box.isExample), offers: writeOffers(offers), settings }, null, 1);

/** Reads such a file. null when it is something else. */
export const readBackup = (text: string): Backup | null => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { app, day, boxes, offers, settings } = raw as Record<string, unknown>;
  if (app !== APP || !Array.isArray(boxes)) return null;
  const { unit, margin } = (typeof settings === 'object' && settings !== null ? settings : {}) as Record<string, unknown>;
  return {
    day: typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '',
    boxes: readBoxes(boxes).filter((box) => !box.isExample),
    offers: readOffers(offers),
    settings: readSettings(unit, margin, settings),
  };
};
