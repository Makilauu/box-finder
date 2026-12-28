import { useEffect } from 'react';
import { Freshness } from '../../app/Freshness.tsx';
import { Header } from '../../app/Header.tsx';
import { NoAnswer } from '../../app/NoAnswer.tsx';
import { href } from '../../app/routes.ts';
import { SavingNotice } from '../../app/SavingNotice.tsx';
import { useApp } from '../../app/state.ts';
import { useTexts } from '../../i18n/language.tsx';
import { ButtonLink } from '../../ui/Button.tsx';
import styles from './PackingScreen.module.css';
import { packingTexts } from './packingTexts.ts';
import { PackingView } from './PackingView.tsx';

/** The box chosen by the seller, step by step. */
export const PackingScreen = () => {
  const t = useTexts(packingTexts);
  const search = useApp((state) => state.search);
  const chosen = useApp((state) => state.chosen);
  const unit = useApp((state) => state.settings.unit);
  const result = search?.results[chosen];
  useEffect(() => {
    document.title = `${t.title} | Box Finder`;
    window.scrollTo(0, 0);
  }, [t]);

  if (!search || !result) return <NoAnswer title={t.title} text={t.none} />;
  return (
    <>
      <Header actions={<ButtonLink href={href('label')}>{t.print}</ButtonLink>} />
      <div className={styles.notices}><SavingNotice /><Freshness stay /></div>
      <PackingView key={`${search.key} ${result.box.id}`} order={search.order} size={result.size} boxName={result.box.name} unit={unit} margin={search.margin} />
    </>
  );
};

export default PackingScreen;
