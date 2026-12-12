import './sites.css';
import { usePath, simulatedDate } from './nav';
import Payroll from './Payroll';
import Brokerage from './Brokerage';
import Lender from './Lender';
import Exchange from './Exchange';

const TITLES: Record<string, string> = {
  payroll: 'Cobblestack Payroll (mock)',
  brokerage: 'Ferncastle Brokerage (mock)',
  lender: 'Quillmoor Home Lending (mock)',
  exchange: 'Brindlecoin (mock)',
};

export default function SitesRoot() {
  const path = usePath();
  const asof = simulatedDate();
  const site = path.split('/')[2] ?? '';
  document.title = TITLES[site] ?? 'Mock site';
  if (site === 'payroll') return <Payroll path={path} asof={asof} />;
  if (site === 'brokerage') return <Brokerage path={path} asof={asof} />;
  if (site === 'lender') return <Lender path={path} asof={asof} />;
  if (site === 'exchange') return <Exchange path={path} asof={asof} />;
  return (
    <p style={{ padding: 24 }}>
      No such mock site. <a href="/">Back to the demo</a>
    </p>
  );
}
