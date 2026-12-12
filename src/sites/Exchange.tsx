// Brindlecoin: a fictional crypto exchange with a tax page.
import DOC from '../../data/doc-urls.json';
import { Link, MockBanner } from './nav';

const base = '/sites/exchange';

export default function Exchange({ path, asof }: { path: string; asof: string }) {
  let body;
  if (path === `${base}/taxes`) body = <Taxes />;
  else if (path === `${base}/activity`) body = <Activity />;
  else body = <Portfolio />;
  return (
    <div className="site-exchange">
      <MockBanner asof={asof} />
      <header className="bx-top">
        <span className="bx-logo">brindlecoin</span>
        <nav className="bx-nav" aria-label="Main">
          <Link href={base}>Portfolio</Link>
          <a href="#" onClick={(e) => e.preventDefault()}>Trade</a>
          <Link href={`${base}/activity`}>Activity</Link>
          <Link href={`${base}/taxes`}>Taxes</Link>
        </nav>
      </header>
      <main className="bx-main">{body}</main>
      <footer className="bx-foot">Brindlecoin Exchange, Inc. is fictional. No real assets, prices or accounts.</footer>
    </div>
  );
}

function Portfolio() {
  return (
    <div>
      <h1>Portfolio</h1>
      <p className="bx-big">Account ...2087</p>
      <p>Balances are hidden in this mock.</p>
    </div>
  );
}

function Activity() {
  return (
    <div>
      <h1>Activity</h1>
      <p>4 sells in 2026. Full history export is not part of this mock.</p>
    </div>
  );
}

function Taxes() {
  return (
    <div>
      <h1>Taxes</h1>
      <div className="bx-card">
        <h2>2026 Form 1099-DA</h2>
        <p>Your 2026 Form 1099-DA is ready. Cost basis is reported only for assets acquired in 2026 or later.</p>
        <a className="bx-btn" href={DOC['1099da-2026.pdf']} download="brindlecoin_1099-DA_2026.pdf">Download 1099-DA</a>
      </div>
      <div className="bx-card bx-dim">
        <h2>Gains &amp; losses report</h2>
        <p>Not a tax form. Coming soon.</p>
      </div>
    </div>
  );
}
