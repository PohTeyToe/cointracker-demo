// Round 2: every reject headline must read as a sentence, whichever check failed first.
import { describe, expect, it } from 'vitest';
import { parseForm } from './parse';
import { verify } from './verify';
import { expectationFor } from './household';

const W2 = (over: { year?: string; ein?: string; name?: string; noAmounts?: string } = {}) =>
  parseForm([
    'Form W-2 Wage and Tax Statement',
    `Tax year ${over.year ?? '2026'}`,
    'Employer: Ostlerworks Robotics, Inc.',
    `Employer EIN ending ${over.ein ?? '4410'}`,
    `Employee: ${over.name ?? 'Maren Ellery'}`,
    ...(over.noAmounts ? [] : ['Box 1 Wages  $1.00', 'Box 2 Withheld  $0.00']),
  ]);
const headline = (f: ReturnType<typeof parseForm>) => verify(f, expectationFor('w2')).headline;

describe('reject headlines', () => {
  it('names the stranger once, without "made out to is"', () =>
    expect(headline(W2({ name: 'Avery Lindqvist' }))).toBe('Rejected: made out to Avery Lindqvist, who is not in this household'));
  it('reads the account check as a sentence', () =>
    expect(headline(W2({ ein: '9999' }))).toBe('Rejected: employer EIN ends 9999, expected 4410'));
  it('reads missing amounts as a sentence', () => expect(headline(W2({ noAmounts: 'y' }))).toMatch(/^Rejected: missing /));
  it('keeps the tax-year wording the recordings store', () =>
    expect(headline(W2({ year: '2025' }))).toBe('Rejected: tax year is 2025, expected 2026'));
  it('never glues a check label to its detail with "is"', () => {
    for (const o of [{ name: 'Avery Lindqvist' }, { ein: '9999' }, { noAmounts: 'y' }, { name: 'Avery Lindqvist and Sam Roe' }])
      expect(headline(W2(o))).not.toMatch(/(made out to|employer ein|amounts|corrected mark) is /i);
  });
});
