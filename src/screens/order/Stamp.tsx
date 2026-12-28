import { INK } from '../../drawing/patterns.ts';
import { common } from '../../i18n/common.ts';
import { useTexts } from '../../i18n/language.tsx';
import { orderTexts } from './orderTexts.ts';

const condensed = { fontStretch: '70%' };

/** The round stamp of the maker, as on real cardboard. */
export const Stamp = ({ className }: { className?: string }) => {
  const words = useTexts(common);
  const t = useTexts(orderTexts);
  return (
    <a href="https://killian.borowiec.ch/" className={className}>
      <span className="unseen">{words.madeBy}</span>
      <svg width="148" height="148" viewBox="0 0 160 160" aria-hidden="true" fill="none" stroke={INK}>
        <circle cx="80" cy="80" r="77" strokeWidth="3.5" />
        <circle cx="80" cy="80" r="70" strokeWidth="1.4" />
        <path d="M21 51H139M21 112H139" strokeWidth="1.4" />
        <g fill={INK} stroke="none" textAnchor="middle">
          <text x="80" y="42" fontSize="16" fontWeight="600">{t.madeBy}</text>
          <text x="80" y="78" fontSize="33" fontWeight="800" style={condensed}>Killian</text>
          <text x="80" y="105" fontSize="33" fontWeight="800" style={condensed}>Borowiec</text>
          <text x="80" y="131" fontSize="16" fontWeight="600">2026</text>
        </g>
      </svg>
    </a>
  );
};
