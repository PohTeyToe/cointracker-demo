import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { readFormFile } from '../../harness/pdf';
import { contextFor, expectationFor, type DocId } from './household';
import { verify } from './verify';
import { parseForm } from './parse';

const file = (f: string) => join(import.meta.dirname, '..', '..', 'public', 'files', f);
const check = async (f: string, id: DocId, priorFile?: string) => {
  const { form } = await readFormFile(file(f));
  const prior = priorFile ? (await readFormFile(file(priorFile))).form : null;
  return verify(form, expectationFor(id), contextFor(id, prior));
};

describe('verifier on the sample PDFs', () => {
  it('accepts the 2026 W-2 and says it has no second source', async () => {
    const v = await check('w2-2026.pdf', 'w2');
    expect(v.outcome).toBe('accept');
    expect(v.checks.find((c) => c.id === 'second')?.status).toBe('note');
  });

  it("rejects last year's W-2 and last year's 1098 on tax year", async () => {
    for (const [f, id] of [['w2-2025.pdf', 'w2'], ['1098-2025.pdf', '1098']] as const) {
      const v = await check(f, id);
      expect(v.outcome).toBe('reject');
      expect(v.checks.find((c) => c.id === 'year')?.status).toBe('fail');
    }
  });

  it("rejects someone else's W-2 on the recipient", async () => {
    const v = await check('w2-2026-other-person.pdf', 'w2');
    expect(v.outcome).toBe('reject');
    expect(v.checks.find((c) => c.id === 'recipient')?.status).toBe('fail');
  });

  it('accepts the 2026 1098 and matches box 1 to synced payments', async () => {
    const v = await check('1098-2026.pdf', '1098');
    expect(v.outcome).toBe('accept');
    expect(v.checks.find((c) => c.id === 'second')?.status).toBe('pass');
  });

  it('rejects a 1098 handed in for the W-2 row', async () => {
    const v = await check('1098-2026.pdf', 'w2');
    expect(v.outcome).toBe('reject');
    expect(v.checks.find((c) => c.id === 'type')?.status).toBe('fail');
  });

  it('accepts the first 1099-B and matches proceeds to synced sells', async () => {
    const v = await check('1099-2026.pdf', '1099b');
    expect(v.outcome).toBe('accept');
    expect(v.checks.find((c) => c.id === 'second')?.status).toBe('pass');
  });

  it('opens a side-by-side review for a CORRECTED 1099-B', async () => {
    const v = await check('1099-2026-corrected.pdf', '1099b', '1099-2026.pdf');
    expect(v.outcome).toBe('review-change');
    expect(v.changes).toEqual([{ box: '1e', label: 'Box 1e Cost or other basis', before: 31207.1, after: 29884.6 }]);
  });

  it('rejects a changed 1099-B with no CORRECTED mark', async () => {
    const v = await check('1099-2026-changed-no-mark.pdf', '1099b', '1099-2026.pdf');
    expect(v.outcome).toBe('reject');
    expect(v.headline).toMatch(/no CORRECTED mark/);
  });

  it('rejects a second download of the same 1099-B', async () => {
    const v = await check('1099-2026.pdf', '1099b', '1099-2026.pdf');
    expect(v.outcome).toBe('reject');
  });

  it('routes the 1099-DA to the CPA with report lots beside the blank basis', async () => {
    const v = await check('1099da-2026.pdf', '1099da');
    expect(v.outcome).toBe('needs-cpa');
    expect(v.basisGaps.map((g) => [g.asset, g.report?.basis])).toEqual([
      ['BTC', 6912.4],
      ['ETH', 3118.75],
    ]);
  });

  it('rejects text with no form in it (no OCR)', () => {
    const v = verify(parseForm(['Hello', 'a photo of a form']), expectationFor('w2'));
    expect(v.outcome).toBe('reject');
    expect(v.checks[0].id).toBe('readable');
  });

  it('flags a second-source mismatch for the CPA instead of rejecting', () => {
    const form = parseForm([
      'Form 1098 Mortgage Interest Statement',
      'Tax year 2026',
      'Lender: Quillmoor Home Lending',
      'Borrowers: Maren Ellery and Jo Ellery',
      'Loan number ending 5520',
      'Box 1 Mortgage interest received  $12,000.00',
    ]);
    const v = verify(form, expectationFor('1098'), contextFor('1098'));
    expect(v.outcome).toBe('needs-cpa');
    expect(v.checks.find((c) => c.id === 'second')?.status).toBe('flag');
  });
});
