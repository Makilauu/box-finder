import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { hasForm, keepPlace, offerStore, returnToTyped } from '../../app/offerState.ts';
import { go, screenOf } from '../../app/routes.ts';
import { type AppState, appStore, findBoxes, newOrder, setDraft, useApp } from '../../app/state.ts';
import { checkDraft, emptyLine, isBlank, MAX_PRODUCTS, positionsOf, type Problem } from '../../domain/order.ts';
import { putLineBack, removeLine } from '../../domain/orderEdit.ts';
import { common, nameOf } from '../../i18n/common.ts';
import { useLanguage, useTexts } from '../../i18n/language.tsx';
import { stopSearch } from '../../packing/client.ts';
import { notify } from '../../ui/toast.ts';
import { FIND_ID, fieldId, NOTHING_ID, problemId, SHIPMENTS_ID } from './ids.ts';
import { orderTexts } from './orderTexts.ts';

const focusOn = (id: string) => document.getElementById(id)?.focus();

/** What was wrong at the last search, asked for here or on another screen, and still is. What is typed since then is not judged before the next one. */
const stillWrong = ({ problems, draft }: Pick<AppState, 'problems' | 'draft'>): Problem[] => {
  if (problems.length === 0) return [];
  const now = checkDraft(draft).problems;
  return problems.filter((problem) => now.some(({ line, field }) => line === problem.line && field === problem.field));
};

/** The product a problem is about: the first one when it is the whole order. */
const lineOf = ({ line }: Problem): string => line ?? appStore.get().draft.lines[0].id;

/** The focus goes where it can be put right, and the words that say what is wrong come into sight: on a phone they may be under the bar. */
const showProblem = (problem: Problem): void => {
  const { field, line } = problem;
  focusOn(field === 'shipments' ? SHIPMENTS_ID : fieldId(lineOf(problem), field === 'lines' ? 'length' : field));
  document.getElementById(problemId(field === 'shipments' ? SHIPMENTS_ID : line ?? NOTHING_ID))?.scrollIntoView({ block: 'nearest' });
};

/** What one does on the Order screen, and where the focus goes next. */
export const useOrderForm = () => {
  const t = useTexts(orderTexts);
  const words = useTexts(common);
  const language = useLanguage();
  const draft = useApp((state) => state.draft);
  const found = useApp((state) => state.problems);
  const problems = useMemo(() => stillWrong({ problems: found, draft }), [found, draft]);
  /** On a phone, the product being edited. */
  const [opened, setOpened] = useState(() => (problems.length > 0 ? lineOf(problems[0]) : ''));
  // Sent here from another screen, because something is missing.
  useEffect(() => {
    const [first] = stillWrong(appStore.get());
    if (first) showProblem(first);
  }, []);

  /** Changes the order, opens a product and gives it the focus. */
  const show = useCallback((id: string, field: Parameters<typeof fieldId>[1], update?: () => void) => {
    flushSync(() => {
      update?.();
      setOpened(id);
    });
    focusOn(fieldId(id, field));
  }, []);

  const openProduct = useCallback((id: string) => show(id, 'product'), [show]);

  const addProduct = () => {
    if (draft.lines.length >= MAX_PRODUCTS) {
      notify(t.full(MAX_PRODUCTS));
      return;
    }
    const line = emptyLine();
    show(line.id, 'name', () => setDraft({ ...draft, lines: [...draft.lines, line] }));
  };

  /** The way back of a message about the order that has just come on the screen. What was typed since is not lost either: it gets its own. */
  const wayBack = useCallback((back: () => void) => {
    const { draft: shown } = appStore.get();
    const { form } = offerStore.get();
    return {
      label: words.undo,
      run: () => {
        const isTouched = appStore.get().draft !== shown || offerStore.get().form !== form;
        const again = keepPlace();
        back();
        if (isTouched) notify(t.orderBack, { label: words.undo, run: again });
      },
    };
  }, [t, words]);

  const startOver = useCallback(() => {
    const before = appStore.get().draft;
    const isNothing = before.lines.every(isBlank) && !hasForm(offerStore.get());
    const back = keepPlace();
    flushSync(newOrder);
    focusOn(fieldId(appStore.get().draft.lines[0].id, 'name'));
    if (isNothing) return;
    notify(before.isExample ? t.exampleCleared : t.orderCleared, wayBack(back));
  }, [t, wayBack]);

  /** From an old offer back to the order that was being typed. */
  const takeBack = () => {
    const back = keepPlace();
    returnToTyped();
    openProduct(appStore.get().draft.lines[0].id);
    notify(t.orderBack, wayBack(back));
  };

  const removeProduct = useCallback((id: string) => {
    const before = appStore.get().draft;
    const at = before.lines.findIndex((line) => line.id === id);
    const after = removeLine(before, id);
    if (after.lines.every(isBlank) && !isBlank(before.lines[at])) {
      // The screen now says "New order", and it is one: nothing of the last client goes to the next.
      startOver();
      return;
    }
    show(after.lines[Math.min(at, after.lines.length - 1)].id, 'product', () => setDraft(after));
    if (isBlank(before.lines[at])) return;
    notify(t.removed(nameOf(before.lines[at].name, positionsOf(before.lines)[at], words)), {
      label: words.undo,
      run: () => show(id, 'product', () => setDraft(putLineBack(appStore.get().draft, id, before, language))),
    });
  }, [show, startOver, t, words, language]);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    const before = appStore.get().search;
    const [first] = await findBoxes();
    if (first) {
      flushSync(() => setOpened(lineOf(first))); // the messages are there when the focus arrives: it reads them
      showProblem(first);
    } else if (appStore.get().search !== before && screenOf(window.location.hash) === 'order') {
      go('box'); // not when the search was stopped, nor when the person has gone elsewhere meanwhile
    }
  };

  const stop = () => {
    stopSearch();
    focusOn(FIND_ID);
  };

  return {
    problems,
    /** Id of the open product, on a phone. */
    open: draft.lines.some(({ id }) => id === opened) ? opened : draft.lines[0].id,
    openProduct, addProduct, removeProduct, startOver, takeBack, search, stop,
  };
};
