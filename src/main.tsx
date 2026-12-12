import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

// One app, two faces: the demo page, and the four mock sites under /sites/ the agent was run against.
const SitesRoot = lazy(() => import('./sites/SitesRoot'));
const App = lazy(() => import('./app/App'));

const isSite = location.pathname.startsWith('/sites/');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>{isSite ? <SitesRoot /> : <App />}</Suspense>
  </StrictMode>,
);
