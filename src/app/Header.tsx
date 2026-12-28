import { useState, type ReactNode } from 'react';
import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { MenuIcon } from '../ui/icons.tsx';
import styles from './Header.module.css';
import { href, type Screen, useHash, useScreen } from './routes.ts';
import { type AppState, updateSettings, useApp } from './state.ts';

/** Screens of the main menu, in the order one goes through them. */
const MENU: readonly Exclude<Screen, 'offers' | 'label'>[] = ['order', 'box', 'packing', 'offer', 'boxes'];
/** What each screen needs from the last search: an answer, even "no box fits", or a box. Offer opens without: it leads to the offers already sent. */
const NEEDS: Partial<Record<Screen, 'answer' | 'box'>> = { box: 'answer', packing: 'box' };
/** The menu entry a screen belongs to. */
const PARENT: Partial<Record<Screen, Screen>> = { offers: 'offer', label: 'packing' };

/** After a reload the answer is still to be worked out, but there is one. */
const whatIsFound = ({ search, lookedAt }: AppState): 'nothing' | 'answer' | 'box' => {
  if (!search && lookedAt === null) return 'nothing';
  return (search ? search.results.length > 0 : lookedAt !== '') ? 'box' : 'answer';
};

/** `actions`: the buttons of the current screen, on the right. */
export const Header = ({ actions }: { actions?: ReactNode }) => {
  const t = useTexts(common);
  const screen = useScreen();
  const hash = useHash();
  const found = useApp(whatIsFound);
  // The menu of phones closes by itself: it is open for one address only.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === hash;
  const current = PARENT[screen] ?? screen;
  const language = t.switchLanguage;
  return (
    <header className={styles.header} data-screen-only>
      <a href={href('order')} className={styles.name}>{t.appName}</a>
      <nav aria-label={t.nav.label} id="menu" className={styles.nav} data-open={open || undefined}>
        {MENU.map((name) => {
          const need = NEEDS[name];
          const off = need !== undefined && found !== 'box' && found !== need;
          return (
            <a
              key={name}
              href={off ? undefined : href(name)}
              aria-current={name === current ? 'page' : undefined}
              aria-disabled={off || undefined}
              title={off ? t.notYet : undefined}
              className={styles.link}
            >
              {t.nav[name]}
            </a>
          );
        })}
      </nav>
      {actions && <div className={styles.actions}>{actions}</div>}
      <button type="button" className={styles.language} lang={language.code} onClick={() => updateSettings({ language: language.code === 'fr' ? 'fr' : 'en' })}>
        <span className={styles.long}>{language.name}</span>
        <span className={styles.short} aria-label={language.name}>{language.short}</span>
      </button>
      <button type="button" className={styles.menu} aria-expanded={open} aria-controls="menu" aria-label={t.menu} onClick={() => setOpenAt(open ? null : hash)}>
        <MenuIcon />
      </button>
    </header>
  );
};
