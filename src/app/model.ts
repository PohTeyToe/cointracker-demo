// Lanes, recorded runs and the page state they drive.
//
// Two kinds of state, kept apart on purpose:
// - facts: which runs have happened (done + the recording that produced them), what is in the Vault,
//   the CPA's decisions. These never move backwards when someone replays or steps back.
// - playback: which recording is on screen and which step it shows. Purely a view.
import type { RunRecord, StepRecord } from './recording';
import type { DocId } from '../verifier/household';

const files = import.meta.glob<RunRecord>('../../data/runs/*.json', { eager: true, import: 'default' });
const ALL_RUNS = Object.values(files);

export type DateId = 'jan' | 'feb' | 'mar';
export const DATES: { id: DateId; iso: string; label: string; what: string }[] = [
  { id: 'jan', iso: '2027-01-20', label: 'Jan 20', what: 'four sites' },
  { id: 'feb', iso: '2027-02-16', label: 'Feb 16', what: '1099 posts' },
  { id: 'mar', iso: '2027-03-03', label: 'Mar 3', what: 'a correction' },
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

export const isHandover = (s: StepRecord | undefined) =>
  !!s && s.actor === 'agent' && (s.action.type === 'handover' || (s.action.type === 'fill' && !!s.guard));

export type CardState = 'pending' | 'approved' | { declined: string };
export type LaneState = {
  // playback
  started: boolean;
  pos: number;
  handedBack: boolean;
  run: number;
  variant?: boolean;
  // facts: set once, the first time a recording of this lane plays to the end
  done: boolean;
  factRun?: number;
  factVariant?: boolean;
  doneSeq?: number; // order in which lanes first finished, for "newest first"
};
export type State = {
  view: DateId; // which date's run is on screen; not the simulated "today"
  playing: boolean;
  lanes: Record<LaneId, LaneState>;
  cards: Partial<Record<LaneId, CardState>>;
  request: 'draft' | 'sent' | 'held';
  basis: 'open' | 'resolved';
  focus: LaneId;
};

export const initialState = (): State => ({
  view: 'jan',
  playing: false,
  lanes: Object.fromEntries(LANES.map((l) => [l.id, { started: false, pos: 0, handedBack: false, run: 1, done: false }])) as Record<LaneId, LaneState>,
  cards: {},
  request: 'draft',
  basis: 'open',
  focus: 'payroll',
});

const setOf = (id: LaneId, variant?: boolean): RunSet => (id === 'lender' && variant ? 'lender-nodates' : id);
const pickRun = (set: RunSet, n?: number) => RUNS[set].find((r) => r.runIndex === n) ?? RUNS[set][0];
export const runSetOf = (s: State, id: LaneId): RunSet => setOf(id, s.lanes[id].variant);

// The recording on screen.
export const runOf = (s: State, id: LaneId) => pickRun(runSetOf(s, id), s.lanes[id].run);
// The recording the facts came from.
export const factRunOf = (s: State, id: LaneId) => {
  const ls = s.lanes[id];
  return ls.done ? pickRun(setOf(id, ls.factVariant), ls.factRun) : undefined;
};

// Move the playback position; the first time a recording reaches its end, it becomes a fact.
export function withPos(s: State, id: LaneId, pos: number): LaneState {
  const ls = s.lanes[id];
  const len = runOf(s, id).steps.length;
  const p = Math.max(1, Math.min(pos, len));
  const reached = p >= len && !ls.done;
  const seq = 1 + Math.max(0, ...LANES.map((l) => s.lanes[l.id].doneSeq ?? 0));
  return { ...ls, started: true, pos: p, ...(reached ? { done: true, factRun: ls.run, factVariant: ls.variant, doneSeq: seq } : {}) };
}

export const atEnd = (s: State, id: LaneId) => s.lanes[id].started && s.lanes[id].pos >= runOf(s, id).steps.length;
// Playback is held at a hand-over until the visitor says they signed in.
export const blocked = (s: State, id: LaneId) => {
  const ls = s.lanes[id];
  return ls.started && !ls.handedBack && ls.pos > 0 && isHandover(runOf(s, id).steps[ls.pos - 1]);
};

// Start a date's run: its first lane plays, the rest follow one site at a time (see advance).
export function startDate(p: State, d: DateId): State {
  const first = LANES.find((x) => x.date === d)!.id;
  return { ...p, view: d, playing: true, focus: first, lanes: { ...p.lanes, [first]: withPos(p, first, 1) } };
}

// One tick of playback. Only the lane on screen moves, so nothing runs out of sight.
// - The focused lane steps forward, unless it is held at a hand-over (the visitor or the page hands it back).
// - When it has finished, the next unstarted lane of the date on screen starts and takes the focus,
//   so the checklist fills one site at a time; then any lane of that date left part-way gets the focus.
// - When nothing is left, playback stops.
export function advance(p: State): State {
  if (!p.playing) return p;
  const f = p.focus;
  if (laneById(f).date === p.view && p.lanes[f].started && !atEnd(p, f)) {
    if (blocked(p, f)) return p;
    return { ...p, lanes: { ...p.lanes, [f]: withPos(p, f, p.lanes[f].pos + 1) } };
  }
  const view = LANES.filter((l) => l.date === p.view);
  const next = view.find((l) => !p.lanes[l.id].started);
  if (next) return { ...p, focus: next.id, lanes: { ...p.lanes, [next.id]: withPos(p, next.id, 1) } };
  const left = view.find((l) => p.lanes[l.id].started && !atEnd(p, l.id));
  if (left) return { ...p, focus: left.id };
  return { ...p, playing: false };
}

export const done = (s: State, id: LaneId) => s.lanes[id].done;
export const cardOf = (s: State, id: LaneId): CardState | undefined =>
  done(s, id) && factRunOf(s, id)?.accepted ? (s.cards[id] ?? 'pending') : undefined;

// The simulated "today": the latest date whose run has started.
export const today = (s: State): DateId => [...DATES].reverse().find((d) => LANES.some((l) => l.date === d.id && s.lanes[l.id].started))?.id ?? 'jan';

// The four documents behind the return, as they stand before any correction.
export const RETURN_INPUTS: LaneId[] = ['payroll', 'lender', 'exchange', 'brokerage-feb'];
export const allInVault = (s: State) => RETURN_INPUTS.every((id) => done(s, id) && s.cards[id] === 'approved');
export const basisOpen = (s: State) => done(s, 'exchange') && factRunOf(s, 'exchange')?.accepted?.verdict.basisGaps.length !== 0 && s.basis !== 'resolved';
export const returnReady = (s: State) => allInVault(s) && !basisOpen(s);

export const dateUnlocked = (s: State, d: DateId) =>
  d === 'jan' || (d === 'feb' && LANES.filter((l) => l.date === 'jan').every((l) => done(s, l.id))) || (d === 'mar' && returnReady(s));

export type Owner = 'Household' | 'Agent' | 'CPA';
export type Status = 'Done' | 'To fetch' | 'Fetching' | 'Your turn' | 'Waiting' | 'Review' | 'Needs CPA' | 'Declined' | 'Failed' | 'Stale' | 'Prepared';
export type RowView = { owner: Owner; status: Status; note: string };

const money = (n: number | null) => (n === null ? 'blank' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 }));
const fmt = (iso?: string) =>
  iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'a later date';

export function returnRow(s: State): { status: Status; note: string } {
  if (!allInVault(s)) {
    const missing = RETURN_INPUTS.filter((id) => !(done(s, id) && s.cards[id] === 'approved')).length;
    return { status: 'Waiting', note: `Waiting on ${missing} of 4 documents to reach the Vault.` };
  }
  if (basisOpen(s)) return { status: 'Waiting', note: 'All four documents are in. Waiting on the CPA to settle the blank 1099-DA basis.' };
  const mar = factRunOf(s, 'brokerage-mar');
  if (mar && s.cards['brokerage-mar'] === 'approved') {
    const ch = mar.accepted?.verdict.changes ?? [];
    return {
      status: 'Stale',
      note: `Prepared from the Feb 16 1099-B. The CORRECTED copy changed ${ch
        .map((c) => `${c.label} from ${money(c.before)} to ${money(c.after)}`)
        .join('; ')}. It needs preparing again before the household signs.`,
    };
  }
  if (mar) return { status: 'Prepared', note: 'Prepared (simulated CPA step). A CORRECTED 1099-B is waiting for the household to review.' };
  return { status: 'Prepared', note: 'Prepared (simulated CPA step). Ready for the household to review.' };
}

function laneRow(s: State, id: LaneId): RowView | null {
  const ls = s.lanes[id];
  if (!ls.started) return null;
  const name = laneById(id).siteName;
  if (!ls.done) {
    if (blocked(s, id)) return { owner: 'Household', status: 'Your turn', note: `${name} wants you to sign in. The agent stopped.` };
    return { owner: 'Agent', status: 'Fetching', note: `On ${name}, step ${ls.pos} of ${runOf(s, id).steps.length}.` };
  }
  const r = factRunOf(s, id)!;
  if (r.outcome === 'waiting') return { owner: 'Agent', status: 'Waiting', note: `Not posted yet. Retry on ${fmt(r.retryOn)}.` };
  if (!r.accepted) return { owner: 'Household', status: 'Failed', note: `This recorded run ended "${r.outcome}". Upload it by hand.` };
  const c = cardOf(s, id);
  if (c && typeof c === 'object') return { owner: 'Household', status: 'Declined', note: `Declined: ${c.declined}.` };
  if (c === 'pending')
    return {
      owner: 'Household',
      status: 'Review',
      note: r.accepted.verdict.outcome === 'review-change' ? 'A CORRECTED version arrived. Compare and approve.' : 'Fetched and checked. Approve to add it to the Vault.',
    };
  // Approved: in the Vault. The 1099-DA still carries the CPA's basis question until it is settled.
  if (id === 'exchange' && basisOpen(s))
    return s.request === 'sent'
      ? { owner: 'Household', status: 'Waiting', note: 'In the Vault. The CPA asked for purchase records for the coins bought before 2026.' }
      : { owner: 'CPA', status: 'Needs CPA', note: 'In the Vault. Basis is blank on sales of coins bought before 2026. A request is drafted for the CPA.' };
  return { owner: 'Household', status: 'Done', note: `In the Vault (${r.accepted.file}).` };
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
