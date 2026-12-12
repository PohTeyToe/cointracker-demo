// Lanes, recorded runs and the page state they drive.
import type { RunRecord, StepRecord } from './recording';
import type { DocId } from '../verifier/household';

const files = import.meta.glob<RunRecord>('../../data/runs/*.json', { eager: true, import: 'default' });
const ALL_RUNS = Object.values(files);

export type DateId = 'jan' | 'feb' | 'mar';
export const DATES: { id: DateId; iso: string; label: string; what: string }[] = [
  { id: 'jan', iso: '2027-01-20', label: 'Jan 20', what: 'First run: four sites' },
  { id: 'feb', iso: '2027-02-16', label: 'Feb 16', what: 'Brokerage posts the 1099' },
  { id: 'mar', iso: '2027-03-03', label: 'Mar 3', what: 'A CORRECTED 1099 appears' },
];

export type LaneId = 'payroll' | 'brokerage-jan' | 'lender' | 'exchange' | 'brokerage-feb' | 'brokerage-mar';
export type Lane = { id: LaneId; date: DateId; docId: DocId; site: string; siteName: string; form: string };
export const LANES: Lane[] = [
  { id: 'payroll', date: 'jan', docId: 'w2', site: 'payroll', siteName: 'Cobblestack Payroll', form: 'W-2' },
  { id: 'brokerage-jan', date: 'jan', docId: '1099b', site: 'brokerage', siteName: 'Ferncastle Brokerage', form: '1099-B' },
  { id: 'lender', date: 'jan', docId: '1098', site: 'lender', siteName: 'Quillmoor Home Lending', form: '1098' },
  { id: 'exchange', date: 'jan', docId: '1099da', site: 'exchange', siteName: 'Brindlecoin', form: '1099-DA' },
  { id: 'brokerage-feb', date: 'feb', docId: '1099b', site: 'brokerage', siteName: 'Ferncastle Brokerage', form: '1099-B' },
  { id: 'brokerage-mar', date: 'mar', docId: '1099b', site: 'brokerage', siteName: 'Ferncastle Brokerage', form: 'CORRECTED 1099-B' },
];
export const laneById = (id: LaneId) => LANES.find((l) => l.id === id)!;

// Recorded runs by run set. 'lender-nodates' is the harder lender page (no dates on the list).
export type RunSet = LaneId | 'lender-nodates';
export const RUNS: Record<RunSet, RunRecord[]> = Object.fromEntries(
  [...LANES.map((l) => l.id), 'lender-nodates'].map((id) => [id, ALL_RUNS.filter((r) => r.lane === id).sort((a, b) => a.runIndex - b.runIndex)]),
) as Record<RunSet, RunRecord[]>;
export const runSetOf = (s: State, id: LaneId): RunSet => (id === 'lender' && s.lanes.lender.variant ? 'lender-nodates' : id);

export const isHandover = (s: StepRecord | undefined) =>
  !!s && s.actor === 'agent' && (s.action.type === 'handover' || (s.action.type === 'fill' && !!s.guard));

export type CardState = 'pending' | 'approved' | { declined: string };
export type LaneState = { started: boolean; pos: number; handedBack: boolean; run: number; variant?: boolean };
export type State = {
  date: DateId;
  lanes: Record<LaneId, LaneState>;
  cards: Partial<Record<LaneId, CardState>>;
  request: 'draft' | 'sent' | 'held';
  focus: LaneId;
};

export const initialState = (): State => ({
  date: 'jan',
  lanes: Object.fromEntries(LANES.map((l) => [l.id, { started: false, pos: 0, handedBack: false, run: 1 }])) as Record<LaneId, LaneState>,
  cards: {},
  request: 'draft',
  focus: 'payroll',
});

export const runOf = (s: State, id: LaneId) => {
  const set = RUNS[runSetOf(s, id)];
  return set.find((r) => r.runIndex === s.lanes[id].run) ?? set[0];
};
export const finished = (s: State, id: LaneId) => {
  const r = runOf(s, id);
  return !!r && s.lanes[id].started && s.lanes[id].pos >= r.steps.length;
};
export const blocked = (s: State, id: LaneId) => {
  const ls = s.lanes[id];
  const r = runOf(s, id);
  return ls.started && !ls.handedBack && ls.pos > 0 && isHandover(r?.steps[ls.pos - 1]);
};
export const cardOf = (s: State, id: LaneId): CardState | undefined =>
  finished(s, id) && runOf(s, id)?.accepted ? (s.cards[id] ?? 'pending') : undefined;
export const dateUnlocked = (s: State, d: DateId) =>
  d === 'jan' ||
  (d === 'feb' && LANES.filter((l) => l.date === 'jan').every((l) => finished(s, l.id))) ||
  (d === 'mar' && allInVault(s));

// The four documents behind the return, as they stand before any correction.
export const RETURN_INPUTS: LaneId[] = ['payroll', 'lender', 'exchange', 'brokerage-feb'];
export const allInVault = (s: State) => RETURN_INPUTS.every((id) => finished(s, id) && s.cards[id] === 'approved');

export type ReturnView = { status: Status | 'Stale' | 'Prepared'; note: string };
export function returnRow(s: State): ReturnView {
  if (!allInVault(s)) {
    const missing = RETURN_INPUTS.filter((id) => !(finished(s, id) && s.cards[id] === 'approved')).length;
    return { status: 'Waiting', note: `Waiting on ${missing} of 4 documents to reach the Vault.` };
  }
  const mar = runOf(s, 'brokerage-mar');
  if (finished(s, 'brokerage-mar') && s.cards['brokerage-mar'] === 'approved') {
    const ch = mar.accepted?.verdict.changes ?? [];
    return {
      status: 'Stale',
      note: `Prepared Feb 24 (simulated) from the Feb 16 1099-B. The CORRECTED copy changed ${ch
        .map((c) => `${c.label} from ${money(c.before)} to ${money(c.after)}`)
        .join('; ')}. It needs preparing again before the household signs.`,
    };
  }
  if (finished(s, 'brokerage-mar'))
    return { status: 'Prepared', note: 'Prepared Feb 24 (simulated). A CORRECTED 1099-B is waiting for the household to review.' };
  return { status: 'Prepared', note: 'Prepared Feb 24 (simulated CPA step). Ready for the household to review.' };
}

export type Owner = 'Household' | 'Agent' | 'CPA';
export type Status = 'Done' | 'To fetch' | 'Fetching' | 'Your turn' | 'Waiting' | 'Review' | 'Needs CPA' | 'Declined' | 'Failed';
export type RowView = { owner: Owner; status: Status; note: string; extra?: Status };

const money = (n: number | null) => (n === null ? 'blank' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 }));
const fmt = (iso?: string) =>
  iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'a later date';

function laneRow(s: State, id: LaneId): RowView | null {
  const ls = s.lanes[id];
  const r = runOf(s, id);
  if (!ls.started || !r) return null;
  if (blocked(s, id)) return { owner: 'Household', status: 'Your turn', note: `${laneById(id).siteName} wants a sign-in code. The agent stopped.` };
  if (!finished(s, id)) return { owner: 'Agent', status: 'Fetching', note: `On ${laneById(id).siteName}, step ${ls.pos} of ${r.steps.length}` };
  if (r.outcome === 'waiting') return { owner: 'Agent', status: 'Waiting', note: `Not posted yet. Retry on ${fmt(r.retryOn)}.` };
  if (!r.accepted) return { owner: 'Household', status: 'Failed', note: `This recorded run ended "${r.outcome}". Upload it by hand.` };
  const c = cardOf(s, id);
  const cpa = r.accepted.verdict.outcome === 'needs-cpa';
  if (c === 'approved')
    return cpa
      ? { owner: 'CPA', status: 'Done', extra: 'Needs CPA', note: 'In the Vault. Basis question is with the CPA.' }
      : { owner: 'Household', status: 'Done', note: `In the Vault (${r.accepted.file}).` };
  if (c && typeof c === 'object') return { owner: 'Household', status: 'Declined', note: `Declined: ${c.declined}` };
  return {
    owner: 'Household',
    status: 'Review',
    extra: cpa ? 'Needs CPA' : undefined,
    note: r.accepted.verdict.outcome === 'review-change' ? 'A CORRECTED version arrived. Compare and approve.' : 'Fetched and checked. Approve to add it to the Vault.',
  };
}

// The checklist row for a document: the latest lane that has something to say wins.
export function docRow(s: State, docId: DocId): RowView {
  const lanes = LANES.filter((l) => l.docId === docId).map((l) => l.id).reverse();
  for (const id of lanes) {
    const v = laneRow(s, id);
    if (v) return v;
  }
  return { owner: 'Agent', status: 'To fetch', note: 'The agent gets this on the next run.' };
}
