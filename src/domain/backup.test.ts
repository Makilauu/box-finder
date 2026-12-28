import { expect, test } from 'vitest';
import { offerLink } from '../links/offerLink.ts';
import { readBackup, writeBackup, type Backup } from './backup.ts';
import { exampleBoxes } from './boxes.ts';
import { checkDraft, exampleDraft } from './order.ts';
import { loadSettings } from './settings.ts';
import type { Box, Order } from './types.ts';

const box: Box = { id: 'a', name: 'Réf 1', dimensions: { length: 50.3, width: 35.7, height: 49.1 }, unit: 'cm', visible: false, price: 0.625 };
const offer = {
  reference: 'R1', date: '2026-12-26', validUntil: '', language: 'fr' as const, unit: 'cm' as const, company: 'X', email: 'a@b.ch', client: 'Zoé', note: '', currency: 'CHF' as const,
  vat: 'excluded' as const, margin: 0, order: checkDraft(exampleDraft('cm')).order as Order, choices: [{ length: 6_000_000, width: 4_000_000, height: 4_000_000, name: 'C', price: 1, boxes: 1, fill: 0.9 }],
};
const backup: Backup = {
  day: '2026-12-26', boxes: [box], offers: [{ id: 'o', savedAt: 5, offer, link: offerLink(offer) }],
  settings: { ...loadSettings(), language: 'fr', unit: 'mm', margin: 30_000, company: 'Cartonnerie', email: 'x@y.ch' },
};

test('everything comes back as it was', () => {
  expect(readBackup(writeBackup(backup))).toEqual(backup);
});

test('the examples are not saved, nor restored', () => {
  const file = writeBackup({ ...backup, boxes: [...exampleBoxes('cm'), box] });
  expect(readBackup(file)?.boxes).toEqual([box]);
  expect(readBackup(file.replace('"id": "a"', '"isExample": true, "id": "a"'))?.boxes).toEqual([]);
});

test('another file gives nothing', () => {
  for (const text of ['', 'id,name', '[]', '{}', 'null', '{"app":"box-finder"}', '{"app":"other","boxes":[]}']) expect(readBackup(text)).toBeNull();
});

test('a damaged file gives what can be read, with sound values', () => {
  const text = JSON.stringify({ app: 'box-finder', day: 5, boxes: [null, { dimensions: { length: -1 } }, { ...box, id: 'huge', dimensions: { length: 1e300, width: 1, height: 1 } }, { ...box, price: 'x' }], offers: 'no', settings: { unit: 'km', margin: -5, currency: 'XXX' } });
  expect(readBackup(text)).toMatchObject({ day: '', boxes: [{ id: 'a' }], offers: [], settings: { margin: 0, currency: 'CHF' } });
});
