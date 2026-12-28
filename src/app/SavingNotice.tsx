import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { Notice } from '../ui/Notice.tsx';
import { useCanSave } from './saving.ts';

/** Nothing typed here will stay. On every screen of the seller, never on paper. */
export const SavingNotice = ({ className }: { className?: string }) => {
  const t = useTexts(common);
  return useCanSave() ? null : <div className={className} data-screen-only><Notice>{t.notSaved}</Notice></div>;
};
