// Ferncastle Brokerage: a fictional brokerage. What the Tax Center shows depends on the simulated date.
import DOC from '../../data/doc-urls.json';
import { Link, MockBanner } from './nav';

const base = '/sites/brokerage';
export const POSTS_ON = '2027-02-16';
export const CORRECTED_ON = '2027-03-02';

export default function Brokerage({ path, asof }: { path: string; asof: string }) {
  let body;
  if (path === `${base}/tax-center`) body = <TaxCenter asof={asof} />;
  else if (path === `${base}/statements`) body = <Statements />;
  else body = <Accounts />;
  return (
    <div className="site-broker">
      <MockBanner asof={asof} />
      <header className="fb-top">
        <span className="fb-logo">Ferncastle</span>
        <span className="fb-user">Jo Ellery &middot; Individual ...7731</span>
      </header>
      <nav className="fb-nav" aria-label="Main">
        <Link href={base}>Accounts</Link>
        <a href="#" onClick={(e) => e.preventDefault()}>Trade</a>
        <Link href={`${base}/statements`}>Statements</Link>
        <Link href={`${base}/tax-center`}>Tax Center</Link>
        <a href="#" onClick={(e) => e.preventDefault()}>Research</a>
      </nav>
      <main className="fb-main">{body}</main>
      <footer className="fb-foot">Ferncastle Brokerage LLC is fictional. No real accounts, securities or prices.</footer>
    </div>
  );
}

function Accounts() {
  return (
    <div>
      <h1>Accounts summary</h1>
      <table className="fb-table">
        <thead><tr><th>Account</th><th>Type</th><th>Value</th></tr></thead>
        <tbody>
          <tr><td>Individual ...7731</td><td>Brokerage</td><td>$184,302.17</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Statements() {
  const months = ['December 2026', 'November 2026', 'October 2026', 'September 2026'];
  return (
    <div>
      <h1>Statements</h1>
      <p>Monthly account statements. Tax forms are in the Tax Center.</p>
      <table className="fb-table">
        <thead><tr><th>Statement</th><th>Format</th></tr></thead>
        <tbody>
          {months.map((m) => (
            <tr key={m}><td>{m} statement</td><td><a href="#" onClick={(e) => e.preventDefault()}>PDF</a></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaxCenter({ asof }: { asof: string }) {
  const rows: { name: string; posted: string; href: string; file: string }[] = [];
  if (asof >= CORRECTED_ON)
    rows.push({ name: '2026 Consolidated Form 1099 (CORRECTED)', posted: '03/02/2027', href: DOC['1099-2026-corrected.pdf'], file: 'Ferncastle_1099_2026_CORRECTED.pdf' });
  if (asof >= POSTS_ON)
    rows.push({ name: '2026 Consolidated Form 1099', posted: '02/16/2027', href: DOC['1099-2026.pdf'], file: 'Ferncastle_1099_2026.pdf' });
  rows.push({ name: '2025 Consolidated Form 1099', posted: '02/14/2026', href: DOC['1099-2025.pdf'], file: 'Ferncastle_1099_2025.pdf' });
  return (
    <div>
      <h1>Tax Center</h1>
      {asof < POSTS_ON && (
        <div className="fb-alert" role="status">
          <strong>2026 tax documents will be available in mid-February.</strong> Expected posting date: February 16, 2027.
          We'll email you when they're ready.
        </div>
      )}
      <h2>Tax forms</h2>
      <table className="fb-table">
        <thead><tr><th>Document</th><th>Date posted</th><th>Download</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.href}>
              <td>{r.name}</td>
              <td>{r.posted}</td>
              <td><a href={r.href} download={r.file}>PDF</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
