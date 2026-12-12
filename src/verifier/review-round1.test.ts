// Regression tests for review round 1 (C1, C3, C4, C6, C7). Each uses the reviewer's repro.
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { readFormBytes } from '../../harness/pdf';
import { parseForm } from './parse';
import { verify } from './verify';
import { contextFor, expectationFor } from './household';

const W2_HEAD = ['Form W-2 Wage and Tax Statement', 'Tax year 2026', 'Employer: Ostlerworks Robotics, Inc.', 'Employer EIN ending 4410'];
const DA_HEAD = ['Form 1099-DA Digital Asset Proceeds From Broker Transactions', 'Tax year 2026', 'Broker: Brindlecoin Exchange, Inc.', 'Recipient: Jo Ellery', 'Account number ending 2087'];

describe('C1: a form needs its amounts', () => {
  it('rejects a headers-only W-2', () => {
    const v = verify(parseForm([...W2_HEAD, 'Employee: Maren Ellery']), expectationFor('w2'));
    expect(v.outcome).toBe('reject');
    expect(v.checks.find((c) => c.id === 'fields')?.status).toBe('fail');
  });
  it('rejects a headers-only 1099-DA instead of "reported on all 0 sales"', () => {
    const v = verify(parseForm(DA_HEAD), expectationFor('1099da'), contextFor('1099da'));
    expect(v.outcome).toBe('reject');
    expect(v.checks.map((c) => c.detail).join(' ')).not.toMatch(/all 0 sales/);
  });
  it('rejects a 1099-DA whose sales do not add up to its total', () => {
    const v = verify(parseForm([...DA_HEAD, 'Box 1f Proceeds (total of sales below)  $500.00', 'BTC  0.1  03/14/2021  05/02/2026  $400.00    X']), expectationFor('1099da'), contextFor('1099da'));
    expect(v.outcome).toBe('reject');
  });
});

describe('C3: whole-name recipient matching', () => {
  const w2 = (name: string) => parseForm([...W2_HEAD, `Employee: ${name}`, 'Box 1 Wages  $1.00', 'Box 2 Withheld  $0.00']);
  it('rejects "Maren Ellery-Smith" on a W-2', () => {
    const v = verify(w2('Maren Ellery-Smith'), expectationFor('w2'));
    expect(v.outcome).toBe('reject');
    expect(v.checks.find((c) => c.id === 'recipient')?.status).toBe('fail');
  });
  it('accepts the exact name', () => expect(verify(w2('Maren Ellery'), expectationFor('w2')).outcome).toBe('accept'));
  it('accepts a joint 1098 only when every name is in the household', () => {
    const f = (names: string) =>
      parseForm(['Form 1098 Mortgage Interest Statement', 'Tax year 2026', 'Lender: Quillmoor Home Lending', `Borrowers: ${names}`, 'Loan number ending 5520', 'Box 1 Mortgage interest received  $13,792.43']);
    expect(verify(f('Maren Ellery and Jo Ellery'), expectationFor('1098'), contextFor('1098')).outcome).toBe('accept');
    expect(verify(f('Maren Ellery and Avery Lindqvist'), expectationFor('1098'), contextFor('1098')).outcome).toBe('reject');
  });
});

describe('C4: the CORRECTED mark', () => {
  const b = (extra: string[]) =>
    parseForm(['Form 1099-B Proceeds', 'Tax year 2026', ...extra, 'Payer: Ferncastle Brokerage LLC', 'Recipient: Jo Ellery', 'Account number ending 7731', 'Box 1d Proceeds  $38,412.55', 'Box 1e Basis  $29,884.60']);
  it('does not read "This is NOT CORRECTED" as the mark, and rejects it as unclear', () => {
    const form = b(['This is NOT CORRECTED']);
    expect(form.corrected).toBe(false);
    expect(verify(form, expectationFor('1099b'), contextFor('1099b')).outcome).toBe('reject');
  });
  it('reads the template mark, a run of its own', () => {
    expect(b(['Tax year 2026  CORRECTED']).corrected).toBe(true);
  });
});

describe('C7: why each basis is blank comes from the row', () => {
  it('does not call a 2026 covered sale "bought before 2026"', () => {
    const v = verify(
      parseForm([...DA_HEAD, 'Box 1f Proceeds (total of sales below)  $2,910.25', 'ETH  1  02/10/2026  10/03/2026  $2,910.25']),
      expectationFor('1099da'),
      contextFor('1099da'),
    );
    expect(v.basisGaps[0].why).toBe('covered-missing');
    expect(v.checks.find((c) => c.id === 'basis')?.detail).not.toMatch(/before 2026/);
  });
});

describe('C6: every page is read', () => {
  const pdf = async (pages: number, formOn: number) => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= pages; i++) {
      const p = doc.addPage([612, 792]);
      const text = i === formOn ? [...W2_HEAD, 'Employee: Maren Ellery', 'Box 1 Wages  $1.00', 'Box 2 Withheld  $0.00'] : [`Cover page ${i}`];
      text.forEach((t, k) => p.drawText(t, { x: 48, y: 740 - k * 20, size: 11, font }));
    }
    return doc.save();
  };
  it('finds a form on page 7', async () => {
    const { form } = await readFormBytes(await pdf(7, 7));
    expect(form.formType).toBe('W-2');
  });
  it('rejects a file over the page limit with a clear message', async () => {
    await expect(readFormBytes(await pdf(51, 1))).rejects.toThrow(/51 pages/);
  });
});
