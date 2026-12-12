// Regression tests for review round 1 (C2, C5, C8, O4) on the page state.
import { describe, expect, it } from 'vitest';
import { advance, dateUnlocked, docRow, initialState, LANES, returnRow, runOf, today, withPos, type LaneId, type State } from './model';

const play = (s: State, id: LaneId) => ({ ...s, lanes: { ...s.lanes, [id]: withPos(s, id, runOf(s, id).steps.length) } });
const approve = (s: State, ...ids: LaneId[]) => ({ ...s, cards: { ...s.cards, ...Object.fromEntries(ids.map((i) => [i, 'approved' as const])) } });

function season(): State {
  let s = initialState();
  for (const l of LANES.filter((x) => x.date !== 'mar')) s = play(s, l.id);
  return approve(s, 'payroll', 'lender', 'exchange', 'brokerage-feb');
}

describe('C2: the return waits on the CPA, not just on four approvals', () => {
  it('stays Waiting while the 1099-DA basis question is open, and Mar 3 stays locked', () => {
    const s = season();
    expect(returnRow(s).status).toBe('Waiting');
    expect(docRow(s, '1099da').status).toBe('Needs CPA');
    expect(dateUnlocked(s, 'mar')).toBe(false);
  });
  it('is Prepared once the CPA marks the basis settled', () => {
    const s = { ...season(), request: 'sent' as const, basis: 'resolved' as const };
    expect(returnRow(s).status).toBe('Prepared');
    expect(dateUnlocked(s, 'mar')).toBe(true);
  });
});

describe('C5 / O1 / O4: facts do not follow playback', () => {
  const stale = () => approve(play({ ...season(), request: 'sent', basis: 'resolved' }, 'brokerage-mar'), 'brokerage-mar');
  it('a stale return stays stale when the correction is replayed from step 1', () => {
    let s = stale();
    expect(returnRow(s).status).toBe('Stale');
    s = { ...s, lanes: { ...s.lanes, 'brokerage-mar': { ...withPos(s, 'brokerage-mar', 1), run: 3 } } };
    expect(returnRow(s).status).toBe('Stale');
  });
  it('stepping Back on a finished lane does not flip its row to Fetching', () => {
    let s = season();
    s = { ...s, lanes: { ...s.lanes, lender: withPos(s, 'lender', 1) } };
    expect(docRow(s, '1098').status).toBe('Done');
  });
  it('the simulated today is the latest date run, not the date being viewed', () => {
    const s = { ...stale(), view: 'jan' as const };
    expect(today(s)).toBe('mar');
  });
});

describe('C8: playback can be paused', () => {
  it('advance does nothing while paused', () => {
    let s = initialState();
    s = { ...s, lanes: { ...s.lanes, lender: withPos(s, 'lender', 1) }, playing: false };
    expect(advance(s).lanes.lender.pos).toBe(1);
    expect(advance({ ...s, playing: true }).lanes.lender.pos).toBe(2);
  });
});
