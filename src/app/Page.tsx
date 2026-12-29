import { useEffect, useRef, type ReactNode } from 'react';
import { useFocusOnTitle } from '../ui/useFocusOnTitle.ts';
import { Header } from './Header.tsx';
import styles from './Page.module.css';
import { SavingNotice } from './SavingNotice.tsx';

interface Props {
  /** Name of the page in the browser tab. */
  title: string;
  /** Buttons of this screen, in the header. On phones they are not there: the screen must also offer them. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** The frame of the seller's screens: header, content, and the focus on the title when one arrives. Packing has its own, as wide as the window. */
export const Page = ({ title, actions, children, className }: Props) => {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = `${title} | Box Finder`;
  }, [title]);
  // In braces: what scrollTo answers must not reach React, which would take it for a clean-up and stop the page.
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useFocusOnTitle(main);
  return (
    <>
      <Header actions={actions} />
      <main ref={main} className={[styles.main, className].filter(Boolean).join(' ')}>
        <SavingNotice />
        {children}
      </main>
    </>
  );
};
