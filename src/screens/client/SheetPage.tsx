import { useState } from 'react';
import type { Language } from '../../domain/types.ts';
import { formatMark } from '../../i18n/format.ts';
import type { PackingSheet } from '../../links/packingLink.ts';
import { PackingView } from '../packing/PackingView.tsx';
import { ClientFrame } from './ClientFrame.tsx';

/** What the QR code of a label opens: how to pack that box, and nothing else. */
export const SheetPage = ({ sheet }: { sheet: PackingSheet }) => {
  const [language, setLanguage] = useState<Language>(sheet.language);
  const mark = formatMark(sheet.size, sheet.unit, language);
  return (
    <ClientFrame language={language} onLanguage={setLanguage} title={`${mark} | Box Finder`} sender={mark} about={sheet.boxName}>
      <PackingView order={sheet.order} size={sheet.size} boxName={sheet.boxName} unit={sheet.unit} margin={sheet.margin} />
    </ClientFrame>
  );
};
