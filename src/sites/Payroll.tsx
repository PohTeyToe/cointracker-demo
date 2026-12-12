// Cobblestack Payroll: a fictional payroll portal. Sign-in, then a one-time code, then tax documents.
import DOC from '../../data/doc-urls.json';
import { useState } from 'react';
import { go, Link, MockBanner } from './nav';

const AUTH = 'cobblestack-auth';
export const PAYROLL_CODE = '482913';
const base = '/sites/payroll';

export default function Payroll({ path, asof }: { path: string; asof: string }) {
  const auth = sessionStorage.getItem(AUTH);
  let body;
  if (auth !== 'in') body = auth === 'code' ? <CodeForm /> : <SignIn />;
  else if (path === `${base}/tax-documents`) body = <TaxDocs />;
  else if (path === `${base}/pay`) body = <PayStatements />;
  else body = <Home />;
  return (
    <div className="site-payroll">
      <MockBanner asof={asof} />
      <header className="pr-top">
        <span className="pr-logo">Cobblestack</span>
        <span className="pr-sub">Employee Self Service</span>
        {auth === 'in' && (
          <button
            className="pr-signout"
            onClick={() => {
              sessionStorage.removeItem(AUTH);
              go(base);
            }}
          >
            Sign out
          </button>
        )}
      </header>
      {auth === 'in' && (
        <nav className="pr-nav" aria-label="Main">
          <Link href={base}>Home</Link>
          <Link href={`${base}/pay`}>Pay Statements</Link>
          <Link href={`${base}/tax-documents`}>Tax Documents</Link>
          <a href="#" onClick={(e) => e.preventDefault()}>Time Off</a>
          <a href="#" onClick={(e) => e.preventDefault()}>My Profile</a>
        </nav>
      )}
      <main className="pr-main">{body}</main>
      <footer className="pr-foot">Cobblestack Payroll Services. Fictional. For a demo only.</footer>
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  return (
    <form
      className="pr-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (email && pw) {
          sessionStorage.setItem(AUTH, 'code');
          go(base);
        }
      }}
    >
      <h1>Employee sign in</h1>
      <p>Ostlerworks Robotics employees: sign in to view pay and tax forms.</p>
      <label>
        Work email
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      <button type="submit">Sign In</button>
      <p className="pr-small">
        <a href="#" onClick={(e) => e.preventDefault()}>Forgot your password?</a>
      </p>
      <p className="pr-mocknote">Mock site: any email and password work here.</p>
    </form>
  );
}

function CodeForm() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  return (
    <form
      className="pr-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim() === PAYROLL_CODE) {
          sessionStorage.setItem(AUTH, 'in');
          go(base);
        } else setErr('That code is not right. Try again.');
      }}
    >
      <h1>Verify it's you</h1>
      <p>We sent a 6-digit code to the phone number ending in 0192.</p>
      <label>
        Verification code
        <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      {err && <p className="pr-err" role="alert">{err}</p>}
      <button type="submit">Verify</button>
      <p className="pr-mocknote">Mock site: the code is {PAYROLL_CODE}. A real site would text it to you.</p>
    </form>
  );
}

function Home() {
  return (
    <div>
      <h1>Welcome, Maren</h1>
      <table className="pr-table">
        <caption>Most recent pay</caption>
        <tbody>
          <tr><th>Pay date</th><td>01/15/2027</td></tr>
          <tr><th>Net pay</th><td>$4,212.88</td></tr>
          <tr><th>Employer</th><td>Ostlerworks Robotics, Inc.</td></tr>
        </tbody>
      </table>
      <p className="pr-notice">Year-end forms for 2026 are now available under Tax Documents.</p>
    </div>
  );
}

function PayStatements() {
  const rows = ['01/15/2027', '12/31/2026', '12/15/2026', '11/30/2026'];
  return (
    <div>
      <h1>Pay Statements</h1>
      <table className="pr-table">
        <thead><tr><th>Pay date</th><th>Net pay</th><th></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}><td>{r}</td><td>$4,212.88</td><td><a href="#" onClick={(e) => e.preventDefault()}>View</a></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaxDocs() {
  const rows = [
    { year: '2026', doc: 'Form W-2', posted: '01/12/2027', href: DOC['w2-2026.pdf'], name: 'W2_2026_Ostlerworks.pdf' },
    { year: '2025', doc: 'Form W-2', posted: '01/14/2026', href: DOC['w2-2025.pdf'], name: 'W2_2025_Ostlerworks.pdf' },
  ];
  return (
    <div>
      <h1>Tax Documents</h1>
      <table className="pr-table">
        <thead><tr><th>Tax year</th><th>Document</th><th>Posted</th><th>Action</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.href}>
              <td>{r.year}</td>
              <td>{r.doc}</td>
              <td>{r.posted}</td>
              <td><a href={r.href} download={r.name}>Download PDF</a></td>
            </tr>
          ))}
          <tr><td>2027</td><td>Form W-4 (on file)</td><td>01/02/2027</td><td><a href="#" onClick={(e) => e.preventDefault()}>View</a></td></tr>
        </tbody>
      </table>
    </div>
  );
}
