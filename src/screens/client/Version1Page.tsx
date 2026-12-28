import { useState } from 'react';
import type { Language } from '../../domain/types.ts';
import { GroupDrawing } from '../../drawing/GroupDrawing.tsx';
import { groupScale } from '../../drawing/groupDrawing.ts';
import { Swatch } from '../../drawing/Swatch.tsx';
import { common } from '../../i18n/common.ts';
import { formatMark, formatNumber, formatSize } from '../../i18n/format.ts';
import type { Version1Offer } from '../../links/version1.ts';
import { offerTexts, summaryOf } from '../../offer/offerTexts.ts';
import { Mark } from '../../ui/Mark.tsx';
import { Panel } from '../../ui/Panel.tsx';
import { ClientFrame } from './ClientFrame.tsx';
import page from './ClientPage.module.css';
import { clientTexts } from './clientTexts.ts';
import { useDrawingFrame } from './useDrawingFrame.ts';

/** An offer sent before 2027 with the first version of the app: shown as it was, without a way to answer. */
export const Version1Page = ({ offer }: { offer: Version1Offer }) => {
  const [language, setLanguage] = useState<Language>('en');
  const t = clientTexts[language];
  const words = common[language];
  const frame = useDrawingFrame();
  const scale = Math.min(...offer.choices.map(({ size, contents }) => (size ? groupScale(size, contents, frame) : Infinity)));
  return (
    <ClientFrame language={language} onLanguage={setLanguage} title="Box Finder" sender="Box Finder">
      <main className={page.main}>
        <div className={page.intro}>
          <Mark max={180}>{t.old.title(offer.choices.length)}</Mark>
          <p className={page.lead}>{t.old.help}</p>
        </div>
        <div className={page.cards} data-count={offer.choices.length}>
          {offer.choices.map(({ name, size, boxes, fill, price, contents }, i) => (
            <article key={i} className={page.card}>
              {/* A link that would have been too long left the positions out. */}
              {size && <GroupDrawing className={page.drawing} size={size} contents={contents} {...frame} maxScale={scale} line={1.7} note={contents.length === 0 ? words.tooManyItems : undefined} />}
              <div className={page.facts}>
                <Mark as="h2" max={66} min={30}>{size ? formatMark(size, offer.unit, language) : name}</Mark>
                {size && name && <p className={page.name}>{name}</p>}
                <p className={page.summary}>{fill === null ? words.boxes(boxes) : summaryOf(boxes, fill, language)}</p>
                {price && <p className={page.price}><strong>{price}</strong></p>}
              </div>
            </article>
          ))}
        </div>
        <Panel className={page.products}>
          <details open>
            <summary>{offerTexts[language].products}</summary>
            <ul>
              {offer.products.map((product, i) => (
                <li key={i}>
                  <Swatch product={i} />
                  <span><strong>{`${formatNumber(product.quantity, language, 0)} ×`}</strong> {words.product(i + 1)}, <span className={page.size}>{formatSize(product, offer.unit, language)}</span></span>
                </li>
              ))}
            </ul>
          </details>
        </Panel>
        <footer className={page.foot}><span>{t.writtenBy}</span><a href="/" target="_top">{t.madeWith}</a></footer>
      </main>
    </ClientFrame>
  );
};
