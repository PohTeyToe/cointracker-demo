// Writes every mock number in one place: the sample PDFs the mock sites serve, the synced
// account data used by the second-source checks, and the CoinTracker report lots (mock).
// Run: npm run forms
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const filesDir = join(root, 'public', 'files');
const dataDir = join(root, 'data');
mkdirSync(filesDir, { recursive: true });

const r2 = (n: number) => Math.round(n * 100) / 100;
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Mortgage: fictional loan, 3.375%, fixed P&I. Interest per payment on the running balance.
const rate = 0.03375;
const pi = 1889.62;
let balance = 421300.0;
const payments: { date: string; total: number; principal: number; interest: number; escrow: number }[] = [];
for (const year of [2025, 2026]) {
  for (let m = 1; m <= 12; m++) {
    const interest = r2((balance * rate) / 12);
    const principal = r2(pi - interest);
    balance = r2(balance - principal);
    payments.push({ date: `${year}-${String(m).padStart(2, '0')}-01`, total: r2(pi + 612.4), principal, interest, escrow: 612.4 });
  }
}
const interestFor = (y: number) => r2(payments.filter((p) => p.date.startsWith(String(y))).reduce((s, p) => s + p.interest, 0));
const balanceEnd = (y: number) => {
  let b = 421300.0;
  for (const p of payments) {
    if (Number(p.date.slice(0, 4)) > y) break;
    b = r2(b - p.principal);
  }
  return b;
};

const sells = [
  { date: '2026-03-09', security: 'Ferncastle Total Market Index Fund', shares: 52, proceeds: 9412.0 },
  { date: '2026-05-21', security: 'Ferncastle International Index Fund', shares: 140, proceeds: 6048.3 },
  { date: '2026-08-14', security: 'Ferncastle Total Market Index Fund', shares: 30, proceeds: 5722.5 },
  { date: '2026-10-02', security: 'Ostlerworks Robotics common stock', shares: 85, proceeds: 12104.0 },
  { date: '2026-12-11', security: 'Ferncastle Bond Index Fund', shares: 260, proceeds: 5125.75 },
];
const proceeds2026 = r2(sells.reduce((s, x) => s + x.proceeds, 0));

const daRows = [
  { asset: 'BTC', units: 0.12, acquired: '03/14/2021', sold: '05/02/2026', proceeds: 9840.0, basis: null as number | null },
  { asset: 'ETH', units: 2.5, acquired: '11/08/2022', sold: '08/19/2026', proceeds: 7125.5, basis: null },
  { asset: 'ETH', units: 1, acquired: '02/10/2026', sold: '10/03/2026', proceeds: 2910.25, basis: 2640.0 },
  { asset: 'SOL', units: 12, acquired: '04/22/2026', sold: '11/16/2026', proceeds: 1968.0, basis: 2214.0 },
];
const reportLots = [
  { asset: 'BTC', units: 0.12, acquired: '03/14/2021', basis: 6912.4 },
  { asset: 'ETH', units: 2.5, acquired: '11/08/2022', basis: 3118.75 },
];

writeFileSync(
  join(dataDir, 'synced.json'),
  JSON.stringify(
    {
      mock: true,
      note: 'Made-up account data standing in for read-only connections. Written by scripts/make-forms.ts.',
      mortgagePayments: payments,
      brokerageSells: sells,
      totals: { mortgageInterest2026: interestFor(2026), mortgageInterest2025: interestFor(2025), brokerageProceeds2026: proceeds2026 },
    },
    null,
    2,
  ) + '\n',
);
writeFileSync(
  join(dataDir, 'report.json'),
  JSON.stringify(
    {
      mock: true,
      note: 'Stand-in for a CoinTracker tax report. Made-up lots and basis; not produced by CoinTracker.',
      taxYear: 2026,
      lots: reportLots,
    },
    null,
    2,
  ) + '\n',
);

type Spec = {
  file: string;
  title: string; // e.g. "Form 1098  Mortgage Interest Statement"
  preTitle?: string;
  taxYear: number;
  corrected?: boolean;
  people: string[]; // "Lender: ...", "Borrowers: ...", "Loan number ending 5520"
  rows: [string, number][];
  da?: typeof daRows;
};

async function makePdf(s: Spec) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${s.title} (SAMPLE, fictional)`);
  doc.setProducer('cointracker-demo scripts/make-forms.ts');
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.1, 0.1, 0.12);
  const grey = rgb(0.45, 0.45, 0.5);

  page.drawText('SAMPLE, fictional', { x: 90, y: 230, size: 64, font: bold, color: rgb(0.93, 0.5, 0.45), opacity: 0.18, rotate: degrees(35) });

  let y = 750;
  page.drawText('SAMPLE, fictional. Made up for a demo. Not a real tax form.', { x: 48, y, size: 9, font, color: grey });
  y -= 30;
  if (s.preTitle) {
    page.drawText(s.preTitle, { x: 48, y, size: 13, font: bold, color: ink });
    y -= 22;
  }
  page.drawText(s.title, { x: 48, y, size: 16, font: bold, color: ink });
  y -= 22;
  page.drawText(`Tax year ${s.taxYear}`, { x: 48, y, size: 11, font, color: ink });
  if (s.corrected) {
    page.drawRectangle({ x: 440, y: y - 6, width: 124, height: 26, borderColor: rgb(0.75, 0.1, 0.1), borderWidth: 1.5 });
    page.drawText('CORRECTED', { x: 458, y: y + 2, size: 13, font: bold, color: rgb(0.75, 0.1, 0.1) });
  }
  y -= 34;
  for (const p of s.people) {
    page.drawText(p, { x: 48, y, size: 10.5, font, color: ink });
    y -= 17;
  }
  y -= 12;
  page.drawLine({ start: { x: 48, y: y + 6 }, end: { x: 564, y: y + 6 }, thickness: 0.8, color: grey });
  y -= 14;
  for (const [label, amt] of s.rows) {
    page.drawText(label, { x: 48, y, size: 10, font, color: ink });
    const txt = usd(amt);
    page.drawText(txt, { x: 564 - font.widthOfTextAtSize(txt, 10.5), y, size: 10.5, font: bold, color: ink });
    page.drawLine({ start: { x: 48, y: y - 7 }, end: { x: 564, y: y - 7 }, thickness: 0.3, color: rgb(0.8, 0.8, 0.82) });
    y -= 24;
  }
  if (s.da) {
    y -= 10;
    const cols = [48, 100, 160, 250, 340, 440, 530];
    const head = ['Asset', 'Units', 'Box 1d Acquired', 'Date sold', 'Box 1f Proceeds', 'Box 1g Basis', 'Box 9'];
    head.forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 8.5, font: bold, color: grey }));
    y -= 18;
    for (const r of s.da) {
      const cells = [r.asset, String(r.units), r.acquired, r.sold, usd(r.proceeds), r.basis === null ? '' : usd(r.basis), r.basis === null ? 'X' : ''];
      cells.forEach((c, i) => c && page.drawText(c, { x: cols[i], y, size: 9.5, font, color: ink }));
      y -= 18;
    }
    y -= 6;
    page.drawText('Box 9 checked: noncovered digital asset (acquired before 2026). Basis not required to be reported.', { x: 48, y, size: 8.5, font, color: grey });
  }
  page.drawText('Copy B, for recipient. Values are fictional.', { x: 48, y: 48, size: 8, font, color: grey });
  writeFileSync(join(filesDir, s.file), await doc.save());
}

const w2 = (file: string, year: number, name: string, wages: number, fed: number): Spec => ({
  file,
  title: 'Form W-2  Wage and Tax Statement',
  taxYear: year,
  people: ['Employer: Ostlerworks Robotics, Inc.', 'Employer EIN ending 4410', `Employee: ${name}`],
  rows: [
    ['Box 1 Wages, tips, other compensation', wages],
    ['Box 2 Federal income tax withheld', fed],
  ],
});
const f1098 = (file: string, year: number): Spec => ({
  file,
  title: 'Form 1098  Mortgage Interest Statement',
  taxYear: year,
  people: ['Lender: Quillmoor Home Lending', 'Borrowers: Maren Ellery and Jo Ellery', 'Loan number ending 5520'],
  rows: [
    ['Box 1 Mortgage interest received from payer(s)/borrower(s)', interestFor(year)],
    ['Box 2 Outstanding mortgage principal', balanceEnd(year - 1)],
  ],
});
const f1099 = (file: string, year: number, proceeds: number, basis: number, corrected = false): Spec => ({
  file,
  preTitle: `${year} Consolidated Form 1099`,
  title: 'Form 1099-B  Proceeds From Broker and Barter Exchange Transactions',
  taxYear: year,
  corrected,
  people: ['Payer: Ferncastle Brokerage LLC', 'Recipient: Jo Ellery', 'Account number ending 7731'],
  rows: [
    ['Box 1d Proceeds (total of 5 sales)', proceeds],
    ['Box 1e Cost or other basis (total)', basis],
    ['Box 4 Federal income tax withheld', 0],
  ],
});

const specs: Spec[] = [
  w2('w2-2026.pdf', 2026, 'Maren Ellery', 148600, 24310),
  w2('w2-2025.pdf', 2025, 'Maren Ellery', 139250, 22480),
  w2('w2-2026-other-person.pdf', 2026, 'Avery Lindqvist', 96400, 13120),
  f1098('1098-2025.pdf', 2025),
  f1098('1098-2026.pdf', 2026),
  f1099('1099-2025.pdf', 2025, 21877.4, 18950.0),
  f1099('1099-2026.pdf', 2026, proceeds2026, 31207.1),
  f1099('1099-2026-corrected.pdf', 2026, proceeds2026, 29884.6, true),
  f1099('1099-2026-changed-no-mark.pdf', 2026, proceeds2026, 29884.6, false),
  {
    file: '1099da-2026.pdf',
    title: 'Form 1099-DA  Digital Asset Proceeds From Broker Transactions',
    taxYear: 2026,
    people: ['Broker: Brindlecoin Exchange, Inc.', 'Recipient: Jo Ellery', 'Account number ending 2087'],
    rows: [['Box 1f Proceeds (total of sales below)', r2(daRows.reduce((s, r) => s + r.proceeds, 0))]],
    da: daRows,
  },
];

for (const s of specs) await makePdf(s);

// The mock sites link to opaque URLs (like a real portal's /download?id=...), so the tax year
// can't be read off the file name. Same bytes as public/files/.
const opaqueDir = join(root, 'public', 'd');
mkdirSync(opaqueDir, { recursive: true });
const urls: Record<string, string> = {};
for (const s of specs) {
  const id = createHash('sha1').update('cointracker-demo:' + s.file).digest('hex').slice(0, 10);
  copyFileSync(join(filesDir, s.file), join(opaqueDir, `${id}.pdf`));
  urls[s.file] = `/d/${id}.pdf`;
}
writeFileSync(join(dataDir, 'doc-urls.json'), JSON.stringify(urls, null, 2) + '\n');
console.log(`wrote ${specs.length} PDFs; 2026 interest ${interestFor(2026)}, 2025 interest ${interestFor(2025)}, proceeds ${proceeds2026}`);
