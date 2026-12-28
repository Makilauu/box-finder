import { common } from '../i18n/common.ts';
import { useTexts } from '../i18n/language.tsx';
import { Button } from '../ui/Button.tsx';
import { Notice } from '../ui/Notice.tsx';
import { go } from './routes.ts';
import { findBoxes, isOutOfDate, useApp } from './state.ts';

/**
 * The order, the gap or the boxes have changed since the answer, or the
 * calculation failed: every screen that shows an answer says it the same way,
 * with the way to a fresh one. `stay`: on this screen, with the new answer.
 * Otherwise one goes to the box first, which may be another one.
 */
export const Freshness = ({ stay = false }: { stay?: boolean }) => {
  const t = useTexts(common);
  const outOfDate = useApp(isOutOfDate);
  const failed = useApp((state) => state.failed);
  const searching = useApp((state) => state.searching);
  const again = async () => {
    const from = window.location.hash;
    const wrong = await findBoxes();
    // Someone who went elsewhere in the meantime is not brought back.
    if (window.location.hash !== from) return;
    if (wrong.length > 0) go('order');
    else if (!stay) go('box');
  };
  if (!outOfDate && !failed) return null;
  return (
    <Notice action={<Button look="solid" aria-disabled={searching || undefined} onClick={searching ? undefined : again}>{searching ? t.oneMoment : failed ? t.tryAgain : t.findAgain}</Button>}>
      {failed ? t.stopped : t.outOfDate}
    </Notice>
  );
};
