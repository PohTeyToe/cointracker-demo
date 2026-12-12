// What the verifier expects for each checklist row, built from the mock household data.
import household from '../../data/household.json';
import synced from '../../data/synced.json';
import report from '../../data/report.json';
import type { Context, Expectation } from './verify';
import type { ParsedForm } from './parse';

export type DocId = 'w2' | '1099b' | '1098' | '1099da';
export type DocSpec = (typeof household.documents)[number] & { docId: DocId };

export const HOUSEHOLD = household;
export const DOCS = household.documents as DocSpec[];
export const docById = (id: DocId) => DOCS.find((d) => d.docId === id)!;

export function expectationFor(id: DocId): Expectation {
  const d = docById(id);
  return {
    docId: d.docId,
    formType: d.formType as Expectation['formType'],
    taxYear: d.taxYear,
    payer: d.payer,
    recipients: d.recipients,
    idLast4: d.idLast4,
    idLabel: d.idLabel,
  };
}

export function contextFor(id: DocId, prior: ParsedForm | null = null): Context {
  if (id === '1098')
    return { prior, second: { kind: 'mortgage-interest', total: synced.totals.mortgageInterest2026, source: 'the 12 synced 2026 mortgage payments (interest part)' } };
  if (id === '1099b')
    return { prior, second: { kind: 'broker-proceeds', total: synced.totals.brokerageProceeds2026, source: 'the 5 synced 2026 sells' } };
  if (id === '1099da') return { prior, report: report.lots };
  return { prior };
}
