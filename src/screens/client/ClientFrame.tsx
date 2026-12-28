import { type ReactNode, useEffect } from 'react';
import type { Language } from '../../domain/types.ts';
import { PatternSheet } from '../../drawing/PatternSheet.tsx';
import { common } from '../../i18n/common.ts';
import { LanguageProvider } from '../../i18n/language.tsx';
import styles from './ClientFrame.module.css';

interface Props {
  language: Language;
  onLanguage: (language: Language) => void;
  /** In the browser tab. */
  title: string;
  /** Who it comes from, in the place of the name of the app. */
  sender: string;
  about?: ReactNode;
  children: ReactNode;
}

/** The frame of the pages opened by a link: the sender's name in the header, no menu, nothing for search engines. */
export const ClientFrame = ({ language, onLanguage, title, sender, about, children }: Props) => {
  const { switchLanguage } = common[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <LanguageProvider value={language}>
      <title>{title}</title>
      <meta name="robots" content="noindex" />
      <PatternSheet />
      <header className={styles.header}>
        <div className={styles.who}>
          <span className={styles.sender}>{sender}</span>
          {about && <span className={styles.about}>{about}</span>}
        </div>
        <button type="button" className={styles.language} lang={switchLanguage.code} onClick={() => onLanguage(switchLanguage.code === 'fr' ? 'fr' : 'en')}>
          <span className={styles.long}>{switchLanguage.name}</span>
          <span className={styles.short} aria-label={switchLanguage.name}>{switchLanguage.short}</span>
        </button>
      </header>
      <div className={styles.page}>{children}</div>
    </LanguageProvider>
  );
};
