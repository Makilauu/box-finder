import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { Button } from './Button.tsx';
import { Notice } from './Notice.tsx';

/** The way out is to reload: a file the browser failed to load once is not asked for again on the same page. The order is kept. */
export const StepsFailed = () => {
  const t = useTexts(common);
  return <Notice action={<Button look="solid" onClick={() => window.location.reload()}>{t.reload}</Button>}>{t.stepsFailed}</Notice>;
};
