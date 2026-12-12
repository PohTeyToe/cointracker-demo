// Plain-code checks on a fetched tax form. The recording harness ran exactly this module
// on every download, and the page runs it again live in "Try to break it".
import type { FormType, ParsedForm } from './parse';

export type Expectation = {
  docId: string;
  formType: FormType;
  taxYear: number;
  payer: string;
  recipients: string[];
  idLast4: string;
  idLabel: string;
};

export type SecondSource = { kind: 'mortgage-interest' | 'broker-proceeds'; total: number; source: string };

export type ReportLot = { asset: string; units: number; acquired: string; basis: number };

export type Context = {
  prior?: ParsedForm | null; // the copy already approved into the Vault, if any
  second?: SecondSource;
  report?: ReportLot[]; // CoinTracker report lots (mock), shown beside blank 1099-DA basis
};

export type CheckStatus = 'pass' | 'fail' | 'flag' | 'note';
export type Check = { id: string; label: string; status: CheckStatus; detail: string };
export type Change = { box: string; label: string; before: number | null; after: number | null };
export type Outcome = 'accept' | 'reject' | 'needs-cpa' | 'review-change';
export type Verdict = { outcome: Outcome; headline: string; checks: Check[]; changes: Change[]; basisGaps: BasisGap[] };
export type BasisGap = { asset: string; units: number; acquired: string; proceeds: number; report: ReportLot | null };

export const BOX_LABELS: Record<FormType, Record<string, string>> = {
  'W-2': { '1': 'Box 1 Wages, tips, other compensation', '2': 'Box 2 Federal income tax withheld' },
  '1098': { '1': 'Box 1 Mortgage interest received', '2': 'Box 2 Outstanding mortgage principal' },
  '1099-B': { '1d': 'Box 1d Proceeds', '1e': 'Box 1e Cost or other basis', '4': 'Box 4 Federal income tax withheld' },
  '1099-DA': { '1f': 'Box 1f Proceeds (total)', '1g': 'Box 1g Cost or other basis (reported total)' },
};

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

function diff(prior: ParsedForm, next: ParsedForm): Change[] {
  const labels = next.formType ? BOX_LABELS[next.formType] : {};
  const keys = [...new Set([...Object.keys(prior.boxes), ...Object.keys(next.boxes)])].sort();
  const changes: Change[] = [];
  for (const k of keys) {
    const a = prior.boxes[k] ?? null;
    const b = next.boxes[k] ?? null;
    if (a !== b) changes.push({ box: k, label: labels[k] ?? `Box ${k}`, before: a, after: b });
  }
  return changes;
}

export function verify(form: ParsedForm, want: Expectation, ctx: Context = {}): Verdict {
  const checks: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) =>
    checks.push({ id, label, status, detail });

  if (!form.formType || form.lineCount === 0) {
    add('readable', 'Readable form', 'fail', 'No form type found in the text layer. Scanned or photographed forms are not supported.');
    return { outcome: 'reject', headline: 'Could not read a tax form in this file', checks, changes: [], basisGaps: [] };
  }

  add(
    'type',
    'Form type',
    form.formType === want.formType ? 'pass' : 'fail',
    form.formType === want.formType ? `Form ${form.formType}` : `Form ${form.formType}, expected Form ${want.formType}`,
  );
  add(
    'year',
    'Tax year',
    form.taxYear === want.taxYear ? 'pass' : 'fail',
    form.taxYear === want.taxYear ? String(form.taxYear) : `${form.taxYear ?? 'missing'}, expected ${want.taxYear}`,
  );
  const payerOk = !!form.payer && norm(form.payer) === norm(want.payer);
  add('payer', 'Issuer', payerOk ? 'pass' : 'fail', payerOk ? form.payer! : `${form.payer ?? 'missing'}, expected ${want.payer}`);
  const rec = form.recipient ? norm(form.recipient) : '';
  const recOk = !!rec && want.recipients.some((r) => rec.includes(norm(r)));
  add(
    'recipient',
    'Made out to',
    recOk ? 'pass' : 'fail',
    recOk ? form.recipient! : `${form.recipient ?? 'missing'}, not a member of this household`,
  );
  const idOk = form.idLast4 === want.idLast4;
  add('id', want.idLabel, idOk ? 'pass' : 'fail', idOk ? `ends ${form.idLast4}` : `ends ${form.idLast4 ?? 'missing'}, expected ${want.idLast4}`);

  if (checks.some((c) => c.status === 'fail')) {
    const first = checks.find((c) => c.status === 'fail')!;
    return { outcome: 'reject', headline: `Rejected: ${first.label.toLowerCase()} is ${first.detail}`, checks, changes: [], basisGaps: [] };
  }

  // A second copy of a form already in the Vault.
  let changes: Change[] = [];
  if (ctx.prior) {
    changes = diff(ctx.prior, form);
    if (changes.length === 0) {
      add('version', 'Against the approved copy', 'fail', 'Same values as the copy already in the Vault. Nothing new.');
      return { outcome: 'reject', headline: 'Rejected: identical to the approved copy', checks, changes, basisGaps: [] };
    }
    if (!form.corrected) {
      add(
        'version',
        'Against the approved copy',
        'fail',
        `${changes.length} value${changes.length > 1 ? 's' : ''} changed but the form has no CORRECTED mark`,
      );
      return { outcome: 'reject', headline: 'Rejected: values changed with no CORRECTED mark', checks, changes, basisGaps: [] };
    }
    add('version', 'Against the approved copy', 'flag', `CORRECTED. ${changes.length} value${changes.length > 1 ? 's' : ''} changed.`);
  } else if (form.corrected) {
    add('version', 'Corrected form', 'note', 'Marked CORRECTED, but no earlier copy is in the Vault to compare with.');
  }

  // Second source: compare with what the read-only account connections already show.
  let mismatch = false;
  if (ctx.second) {
    const key = form.formType === '1098' ? '1' : form.formType === '1099-B' ? '1d' : null;
    const val = key ? form.boxes[key] : undefined;
    if (val === undefined) {
      add('second', 'Second source', 'flag', 'The form has no value to compare.');
      mismatch = true;
    } else {
      const ok = Math.abs(val - ctx.second.total) < 1;
      mismatch = !ok;
      add(
        'second',
        'Second source',
        ok ? 'pass' : 'flag',
        `${usd(val)} on the form, ${usd(ctx.second.total)} from ${ctx.second.source}${ok ? '' : `. Off by ${usd(Math.abs(val - ctx.second.total))}`}`,
      );
    }
  } else if (form.formType === 'W-2') {
    add('second', 'Second source', 'note', 'None. Synced deposits are take-home pay, not box 1 wages, so they cannot confirm it.');
  }

  // 1099-DA: basis may be blank for coins acquired before 2026 (noncovered).
  const basisGaps: BasisGap[] = [];
  if (form.formType === '1099-DA') {
    for (const r of form.daRows) {
      if (r.basis === null) {
        const lot = ctx.report?.find((l) => l.asset === r.asset && l.acquired === r.acquired && l.units === r.units) ?? null;
        basisGaps.push({ asset: r.asset, units: r.units, acquired: r.acquired, proceeds: r.proceeds, report: lot });
      }
    }
    const covered = form.daRows.length - basisGaps.length;
    add(
      'basis',
      'Cost basis reported',
      basisGaps.length ? 'flag' : 'pass',
      basisGaps.length
        ? `Blank on ${basisGaps.length} of ${form.daRows.length} sales (bought before 2026, box 9 noncovered). ${covered} reported.`
        : `Reported on all ${form.daRows.length} sales.`,
    );
  }

  if (changes.length) {
    return { outcome: 'review-change', headline: 'Corrected form: review what changed', checks, changes, basisGaps };
  }
  if (basisGaps.length) {
    return { outcome: 'needs-cpa', headline: 'Accepted as a document. Basis gap goes to the CPA', checks, changes, basisGaps };
  }
  if (mismatch) {
    return { outcome: 'needs-cpa', headline: 'Form checks pass. Second source disagrees, so the CPA looks', checks, changes, basisGaps };
  }
  return { outcome: 'accept', headline: 'All checks passed. Ready for your approval', checks, changes, basisGaps };
}
