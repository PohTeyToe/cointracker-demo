// A tiny router and the simulated date for the four mock sites.
import { useEffect, useState, type AnchorHTMLAttributes } from 'react';

export function usePath() {
  // The counter forces a render even when the path stays the same (e.g. after signing in).
  const [state, setState] = useState({ path: location.pathname, n: 0 });
  useEffect(() => {
    const on = () => setState((s) => ({ path: location.pathname, n: s.n + 1 }));
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return state.path;
}

export function go(href: string) {
  history.pushState(null, '', href);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}

export function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        go(href);
      }}
      {...rest}
    />
  );
}

// The simulated date comes from ?asof=YYYY-MM-DD on first load and sticks for the tab.
const KEY = 'demo-asof';
export function simulatedDate(): string {
  const q = new URLSearchParams(location.search).get('asof');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) sessionStorage.setItem(KEY, q);
  return sessionStorage.getItem(KEY) ?? '2027-01-20';
}

export function niceDate(iso: string) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function MockBanner({ asof }: { asof: string }) {
  return (
    <div className="mock-banner" role="note">
      Mock site for a demo. Not a real company or account. Simulated date: {niceDate(asof)}.{' '}
      <a href="/">Back to the demo</a>
    </div>
  );
}
