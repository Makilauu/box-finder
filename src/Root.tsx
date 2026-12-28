import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';
import { useHash } from './app/routes.ts';
import { isLink } from './links/envelope.ts';

// Two separate loads: a client who opens an offer does not download the seller's screens.
const App = lazy(() => import('./app/App.tsx'));
const Received = lazy(() => import('./screens/client/Received.tsx'));

/** The seller's app, or what someone received by a link. */
export const Root = () => {
  const hash = useHash();
  const received = isLink(hash) || window.location.pathname.startsWith('/shared') || new URLSearchParams(window.location.search).has('shared');
  return (
    <ErrorBoundary key={received ? hash : 'app'} received={received}>
      <Suspense fallback={null}>{received ? <Received /> : <App />}</Suspense>
    </ErrorBoundary>
  );
};
