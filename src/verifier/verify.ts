// Plain-code checks on a fetched tax form. The recording harness ran exactly this module
// on every download, and the page runs it again live in "Try to break it".
import type { DaRow, FormType, ParsedForm } from './parse';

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
  priorLabel?: string; // how to name that copy; the page's checker compares with a fixed sample
  second?: SecondSource;
  report?: ReportLot[]; // CoinTracker report lots (mock), shown beside blank 1099-DA basis
};

export type CheckStatus = 'pass' | 'fail' | 'flag' | 'note';
export type Check = { id: string; label: string; status: CheckStatus; detail: string };
export type Change = { box: string; label: string; before: number | null; after: number | null };
export type Outcome = 'accept' | 'reject' | 'needs-cpa' | 'review-change';
export type Verdict = { outcome: Outcome; headline: string; checks: Check[]; changes: Change[]; basisGaps: BasisGap[] };
export type GapWhy = 'noncovered-pre2026' | 'covered-missing' | 'inconsistent';
export type BasisGap = { asset: string; units: number; acquired: string; proceeds: number; report: ReportLot | null; why: GapWhy };

// Why a basis box is blank, from the row's own fields: box 9 and the acquisition year.
export const GAP_TEXT: Record<GapWhy, string> = {
  'noncovered-pre2026': 'bought before 2026 and marked noncovered (box 9), so the broker did not have to report basis',
  'covered-missing': 'covered sales (box 9 unchecked) with no basis, which the broker should have reported',
  inconsistent: 'marked noncovered but bought in 2026 or later, which does not add up',
};
function gapReason(r: DaRow): GapWhy {
  const year = Number(r.acquired.slice(-4));
  if (!r.noncovered) return 'covered-missing';
  return year < 2026 ? 'noncovered-pre2026' : 'inconsistent';
}

export const BOX_LABELS: Record<FormType, Record<string, string>> = {
  'W-2': { '1': 'Box 1 Wages, tips, other compensation', '2': 'Box 2 Federal income tax withheld' },
  '1098': { '1': 'Box 1 Mortgage interest received', '2': 'Box 2 Outstanding mortgage principal' },
  '1099-B': { '1d': 'Box 1d Proceeds', '1e': 'Box 1e Cost or other basis', '4': 'Box 4 Federal income tax withheld' },
  '1099-DA': { '1f': 'Box 1f Proceeds (total)', '1g': 'Box 1g Cost or other basis (reported total)' },
};

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, ' ').trim();
export const splitNames = (s: string) =>
  s
    .split(/\s+and\s+|\s*&\s*|\s*,\s*/i)
    .map((x) => x.trim())
    .filter(Boolean);

// The fields each form must carry before it can be accepted.
const REQUIRED: Record<FormType, string[]> = { 'W-2': ['1', '2'], '1098': ['1'], '1099-B': ['1d', '1e'], '1099-DA': ['1f'] };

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
  // A failed check also gives the sentence the reject headline uses; it defaults to "<label> is <detail>".
  const reasons = new Map<string, string>();
  const add = (id: string, label: string, status: CheckStatus, detail: string, why?: string) => {
    checks.push({ id, label, status, detail });
    if (status === 'fail') reasons.set(id, why ?? `${label.toLowerCase()} is ${detail}`);
  };

  if (!form.formType || form.lineCount === 0) {
    add('readable', 'Readable form', 'fail', 'No form type found in the text layer. Scanned or photographed forms are not supported.');
    return { outcome: 'reject', headline: 'Could not read a tax form in this file', checks, changes: [], basisGaps: [] };
  }
  // Two forms in one file (say, two W-2s merged) would mix one person's name with another's amounts.
  if (form.conflicts?.length)
    add('single', 'One form', 'fail', `${form.conflicts.join(', ')} differ between parts of the file`,
      `the file holds more than one form (${form.conflicts.join(', ')} differ)`);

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
  // Every name on the form must be a household member, compared as whole names.
  // Joint forms list names joined by "and", "&" or commas.
  const names = form.recipient ? splitNames(form.recipient) : [];
  const members = new Set(want.recipients.map(norm));
  const strangers = names.filter((n) => !members.has(norm(n)));
  const recOk = names.length > 0 && strangers.length === 0;
  add(
    'recipient',
    'Made out to',
    recOk ? 'pass' : 'fail',
    recOk
      ? form.recipient!
      : names.length === 0
        ? 'missing, expected a household member'
        : `${strangers.join(' and ')} ${strangers.length > 1 ? 'are not members' : 'is not a member'} of this household`,
    names.length === 0
      ? 'no recipient name on the form'
      : `made out to ${strangers.join(' and ')}, ${strangers.length > 1 ? 'who are' : 'who is'} not in this household`,
  );
  const idOk = form.idLast4 === want.idLast4;
  const idSeen = form.idLast4 ? `ends ${form.idLast4}` : 'is missing';
  add('id', want.idLabel, idOk ? 'pass' : 'fail', idOk ? `ends ${form.idLast4}` : `${idSeen}, expected ${want.idLast4}`,
    `${want.idLabel.replace(/^\w/, (c) => c.toLowerCase())} ${idSeen}, expected ${want.idLast4}`);

  // The money fields the form exists for, and for a 1099-DA, sales that add up to its total.
  const missing = REQUIRED[form.formType].filter((k) => form.boxes[k] === undefined);
  const labels = BOX_LABELS[form.formType];
  if (missing.length) {
    const what = `missing ${missing.map((k) => labels[k] ?? `box ${k}`).join(', ')}`;
    add('fields', 'Amounts', 'fail', what, what);
  } else if (form.formType === '1099-DA') {
    const sum = Math.round(form.daRows.reduce((t, r) => t + r.proceeds, 0) * 100) / 100;
    const total = form.boxes['1f'];
    if (form.daRows.length === 0) add('fields', 'Amounts', 'fail', 'no sales listed', 'no sales listed');
    else if (Math.abs(sum - total) >= 0.01) {
      const what = `sales add up to ${usd(sum)}, the form total says ${usd(total)}`;
      add('fields', 'Amounts', 'fail', what, what);
    }
    else add('fields', 'Amounts', 'pass', `${form.daRows.length} sales, adding up to the ${usd(total)} total`);
  } else {
    add('fields', 'Amounts', 'pass', REQUIRED[form.formType].map((k) => `${labels[k]?.split(' ').slice(0, 2).join(' ') ?? k} ${usd(form.boxes[k])}`).join(', '));
  }
  if (form.correctedUnclear)
    add('mark', 'CORRECTED mark', 'fail', 'the word "corrected" appears, but not as the form\u2019s CORRECTED mark, so the version is unclear',
      'the word "corrected" appears, but not as the CORRECTED mark, so the version is unclear');

  if (checks.some((c) => c.status === 'fail')) {
    const first = checks.find((c) => c.status === 'fail')!;
    return { outcome: 'reject', headline: `Rejected: ${reasons.get(first.id)}`, checks, changes: [], basisGaps: [] };
  }

  // A second copy of a form already in the Vault.
  let changes: Change[] = [];
  if (ctx.prior) {
    changes = diff(ctx.prior, form);
    if (changes.length === 0) {
      add('version', 'Against the approved copy', 'fail', `Same values as ${ctx.priorLabel ?? 'the copy already in the Vault'}. Nothing new.`);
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
        basisGaps.push({ asset: r.asset, units: r.units, acquired: r.acquired, proceeds: r.proceeds, report: lot, why: gapReason(r) });
      }
    }
    const reported = form.daRows.length - basisGaps.length;
    const kinds = [...new Set(basisGaps.map((g) => g.why))];
    add(
      'basis',
      'Cost basis reported',
      basisGaps.length ? 'flag' : 'pass',
      basisGaps.length
        ? `Blank on ${basisGaps.length} of ${form.daRows.length} sales, reported on ${reported}. ${kinds
            .map((k) => `${basisGaps.filter((g) => g.why === k).length} ${GAP_TEXT[k]}`)
            .join('; ')}.`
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
