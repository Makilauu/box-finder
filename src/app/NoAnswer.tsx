import type { ReactNode } from 'react';
import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { ButtonLink } from '../ui/Button.tsx';
import { Mark } from '../ui/Mark.tsx';
import { Freshness } from './Freshness.tsx';
import styles from './NoAnswer.module.css';
import { Page } from './Page.tsx';
import { href, type Screen } from './routes.ts';
import { useApp } from './state.ts';

interface Props {
  title: string;
  /** What is missing, and the way there: usually the order. */
  text: string;
  go?: string;
  screen?: Screen;
  /** Something else to know, above the rest: usually that the calculation failed. */
  notice?: ReactNode;
  /** Another way out, below. */
  children?: ReactNode;
}

/** A screen that shows an answer, as long as there is none. After a reload, the answer is on its way. */
export const NoAnswer = ({ title, text, go, screen = 'order', notice = <Freshness stay />, children }: Props) => {
  const words = useTexts(common);
  const coming = useApp((state) => state.searching && state.lookedAt !== null);
  return (
    <Page title={title} className={styles.screen}>
      {notice}
      <Mark>{coming ? words.oneMoment : title}</Mark>
      {!coming && (
        <>
          <p className={styles.text}>{text}</p>
          <ButtonLink look="solid" href={href(screen)}>{go ?? words.toOrder}</ButtonLink>
          {children}
        </>
      )}
    </Page>
  );
};
