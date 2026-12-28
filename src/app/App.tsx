import { lazy, Suspense, useDeferredValue, useEffect, useLayoutEffect, type ComponentType } from 'react';
import { PatternSheet } from '../drawing/PatternSheet.tsx';
import { LanguageProvider } from '../i18n/language.tsx';
import { OrderScreen } from '../screens/order/OrderScreen.tsx';
import { Toasts } from '../ui/Toasts.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { type Screen, useScreen } from './routes.ts';
import { followOtherTabs, resume, useApp } from './state.ts';

// The order screen comes first and is always needed. The others load when one goes there.
const SCREENS: Record<Screen, ComponentType> = {
  order: OrderScreen,
  box: lazy(() => import('../screens/box/BoxScreen.tsx')),
  packing: lazy(() => import('../screens/packing/PackingScreen.tsx')),
  label: lazy(() => import('../screens/packing/LabelScreen.tsx')),
  offer: lazy(() => import('../screens/offer/OfferScreen.tsx')),
  offers: lazy(() => import('../screens/offer/OffersScreen.tsx')),
  boxes: lazy(() => import('../screens/boxes/BoxesScreen.tsx')),
};

/** They show an answer. When the page is reloaded there, it is worked out again before the first drawing. */
const NEED_AN_ANSWER: ReadonlySet<Screen> = new Set(['box', 'packing', 'label', 'offer']);

/** The seller's side of the app. The client's side is in screens/client. */
export const App = () => {
  const language = useApp((state) => state.settings.language);
  const screen = useScreen();
  // The first time a screen loads, the one before stays until it is ready.
  const shown = useDeferredValue(screen);
  const Current = SCREENS[shown];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(followOtherTabs, []);
  useLayoutEffect(() => {
    if (NEED_AN_ANSWER.has(screen)) resume();
  }, [screen]);
  return (
    <LanguageProvider value={language}>
      <PatternSheet />
      <Suspense fallback={null}>
        <ErrorBoundary key={shown}>
          <Current />
        </ErrorBoundary>
      </Suspense>
      <Toasts />
    </LanguageProvider>
  );
};

export default App;
