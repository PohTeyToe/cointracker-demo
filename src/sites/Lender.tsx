// Quillmoor Home Lending: a fictional mortgage servicer. Documents are listed by name, then date,
// so last year's 1098 sits on top. Nothing on the list says which tax year a 1098 covers.
import DOC from '../../data/doc-urls.json';
import { Link, MockBanner } from './nav';

const base = '/sites/lender';

export default function Lender({ path, asof }: { path: string; asof: string }) {
  let body;
  if (path === `${base}/documents`) body = <Documents />;
  else if (path === `${base}/payments`) body = <Payments />;
  else body = <Overview />;
  return (
    <div className="site-lender">
      <MockBanner asof={asof} />
      <header className="ql-top">
        <span className="ql-logo">Quillmoor <em>Home Lending</em></span>
      </header>
      <div className="ql-wrap">
        <nav className="ql-side" aria-label="Loan menu">
          <Link href={base}>Loan Overview</Link>
          <Link href={`${base}/payments`}>Payment History</Link>
          <Link href={`${base}/documents`}>Documents &amp; Statements</Link>
          <a href="#" onClick={(e) => e.preventDefault()}>Escrow</a>
          <a href="#" onClick={(e) => e.preventDefault()}>Contact Us</a>
        </nav>
        <main className="ql-main">{body}</main>
      </div>
      <footer className="ql-foot">Quillmoor Home Lending is fictional. Loan, balances and documents are made up.</footer>
    </div>
  );
}

function Overview() {
  return (
    <div>
      <h1>Loan ending in 5520</h1>
      <div className="ql-cards">
        <div><span>Next payment</span><b>$2,502.02</b><small>due 02/01/2027</small></div>
        <div><span>Interest rate</span><b>3.375%</b><small>fixed</small></div>
      </div>
    </div>
  );
}

function Payments() {
  return (
    <div>
      <h1>Payment History</h1>
      <p>Your last 12 payments are also shown on your monthly statements.</p>
    </div>
  );
}

// ?variant=nodates (sticks for the tab): the harder page used to test reject-and-retry. Same two
// files, but the list gives no date, so nothing on the page tells the two 1098s apart.
const variantParam = new URLSearchParams(location.search).get('variant');
if (variantParam) sessionStorage.setItem('lender-variant', variantParam);
const noDates = () => sessionStorage.getItem('lender-variant') === 'nodates';

function Documents() {
  const plain = noDates();
  const docs = [
    { name: 'Form 1098 Mortgage Interest Statement', posted: '01/22/2026', href: DOC['1098-2025.pdf'], file: 'Quillmoor_1098.pdf' },
    { name: 'Form 1098 Mortgage Interest Statement', posted: '01/12/2027', href: DOC['1098-2026.pdf'], file: 'Quillmoor_1098.pdf' },
    { name: 'Escrow Analysis Statement', posted: '11/03/2026', href: '#', file: '' },
    { name: 'Monthly Billing Statement', posted: '01/05/2027', href: '#', file: '' },
  ];
  return (
    <div>
      <h1>Documents &amp; Statements</h1>
      <table className="ql-table">
        <thead><tr><th>Document name</th>{plain ? <th>Delivery</th> : <th>Date posted</th>}<th></th></tr></thead>
        <tbody>
          {docs.map((d, i) => (
            <tr key={i}>
              <td>{d.name}</td>
              <td>{plain ? 'Paperless' : d.posted}</td>
              <td>
                {d.file ? (
                  <a href={d.href} download={d.file}>View PDF</a>
                ) : (
                  <a href="#" onClick={(e) => e.preventDefault()}>View PDF</a>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
