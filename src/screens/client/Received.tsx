import { useMemo, useState } from 'react';
import { useHash } from '../../app/routes.ts';
import { loadSettings } from '../../domain/settings.ts';
import type { Language } from '../../domain/types.ts';
import { open } from '../../links/envelope.ts';
import { readOffer } from '../../links/offerLink.ts';
import { readPackingSheet } from '../../links/packingLink.ts';
import { readReply } from '../../links/replyLink.ts';
import { readVersion1Link } from '../../links/version1.ts';
import { ButtonLink } from '../../ui/Button.tsx';
import { Mark } from '../../ui/Mark.tsx';
import { ReplyPage } from '../offer/ReplyPage.tsx';
import { ClientFrame } from './ClientFrame.tsx';
import { ClientPage } from './ClientPage.tsx';
import { clientTexts } from './clientTexts.ts';
import styles from './Message.module.css';
import { SheetPage } from './SheetPage.tsx';
import { Version1Page } from './Version1Page.tsx';

/** Everything that is opened by a link: an offer, how to pack a box, an answer, or an old offer of version 1. */
export const Received = () => {
  const hash = useHash();
  const shared = new URLSearchParams(window.location.search).get('shared');
  // A new link in the same tab is a new page: `key` forgets what was chosen in the one before.
  return useMemo(() => {
    const opened = open(hash);
    if (opened.state === 'ok') {
      const offer = opened.kind === 'o' ? readOffer(opened.content) : null;
      if (offer) return <ClientPage key={hash} offer={offer} />;
      const sheet = opened.kind === 'p' ? readPackingSheet(opened.content) : null;
      if (sheet) return <SheetPage key={hash} sheet={sheet} />;
      const reply = opened.kind === 'r' ? readReply(opened.content) : null;
      if (reply) return <ReplyPage key={hash} reply={reply} />;
      return <Message about="broken" />;
    }
    if (opened.state === 'none' && shared !== null) {
      const old = readVersion1Link(shared);
      return old ? <Version1Page offer={old} /> : <Message about="broken" />;
    }
    return <Message about={opened.state === 'none' ? 'empty' : opened.state === 'unknown' ? 'unknown' : 'broken'} />;
  }, [hash, shared]);
};

export default Received;

/** Nothing to show: say why, and what to do. */
const Message = ({ about }: { about: 'broken' | 'unknown' | 'empty' }) => {
  const [language, setLanguage] = useState<Language>(() => usualLanguage());
  const t = clientTexts[language];
  return (
    <ClientFrame language={language} onLanguage={setLanguage} title={t[about].title} sender="Box Finder">
      <main className={styles.message}>
        <Mark>{t[about].title}</Mark>
        <p>{t[about].text}</p>
        {/* This page may be shown inside another site, the rest of the app may not. */}
        <ButtonLink href="/" target="_top">{t.toApp}</ButtonLink>
      </main>
    </ClientFrame>
  );
};

/** The language of someone we know nothing about: the one they chose here before, or the one of their browser. */
const usualLanguage = (): Language =>
  loadSettings().language === 'fr' || /^fr/i.test(window.navigator.language ?? '') ? 'fr' : 'en';
