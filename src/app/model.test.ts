// Regression tests for review round 1 (C2, C5, C8, O4) on the page state.
import { describe, expect, it } from 'vitest';
import { advance, blocked, dateUnlocked, docRow, initialState, LANES, returnRow, runOf, startDate, today, withPos, type LaneId, type State } from './model';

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

describe('Sequential playback: one site at a time', () => {
  const run = (s: State, max = 200) => {
    for (let i = 0; i < max && s.playing; i++) {
      const held = LANES.find((l) => blocked(s, l.id));
      s = held ? { ...s, lanes: { ...s.lanes, [held.id]: { ...s.lanes[held.id], handedBack: true } } } : advance(s);
    }
    return s;
  };
  it('starts only the first Jan 20 lane, and the others wait', () => {
    const s = startDate(initialState(), 'jan');
    expect(s.lanes.payroll.started).toBe(true);
    expect(s.lanes.lender.started).toBe(false);
    expect(docRow(s, '1098').status).toBe('To fetch');
  });
  it('holds at the payroll hand-over without starting the next site', () => {
    let s = startDate(initialState(), 'jan');
    s = advance(s);
    expect(s).toBe(advance(s));
    expect(s.playing).toBe(true);
    expect(s.lanes['brokerage-jan'].started).toBe(false);
  });
  it('plays every Jan 20 lane to the end once handed back, then stops, and leaves Feb 16 alone', () => {
    const s = run(startDate(initialState(), 'jan'));
    expect(s.playing).toBe(false);
    for (const l of LANES.filter((x) => x.date === 'jan')) expect(s.lanes[l.id].done).toBe(true);
    expect(s.lanes['brokerage-feb'].started).toBe(false);
    expect(s.focus).toBe('exchange');
  });
});

describe('Codex 2026-12-13: only the lane on screen moves', () => {
  it('replaying the lender during the payroll hand-over plays the lender, then the rest, then returns to payroll', () => {
    let s = advance(startDate(initialState(), 'jan'));
    expect(blocked(s, 'payroll')).toBe(true);
    s = { ...s, focus: 'lender', lanes: { ...s.lanes, lender: { ...s.lanes.lender, variant: true } } };
    s = { ...s, lanes: { ...s.lanes, lender: withPos(s, 'lender', 1) } };
    for (let i = 0; i < 40 && s.playing && s.focus !== 'payroll'; i++) s = advance(s);
    expect(s.lanes.payroll.pos).toBe(1);
    expect(s.lanes.lender.done && s.lanes['brokerage-jan'].done && s.lanes.exchange.done).toBe(true);
    // Back at payroll, still held: playback stays alive for the hand-back.
    expect(s.focus).toBe('payroll');
    expect(s.playing).toBe(true);
  });
  it('a lane of another date does not move while a different date is on screen', () => {
    let s = startDate(initialState(), 'jan');
    s = { ...s, view: 'feb', lanes: { ...s.lanes, 'brokerage-feb': withPos(s, 'brokerage-feb', 1) } };
    s = advance(advance({ ...s, view: 'jan', focus: 'payroll' }));
    expect(s.lanes['brokerage-feb'].pos).toBe(1);
  });
});

describe('Codex 2026-12-13 round 2: newest first means finished last', () => {
  it('records the order lanes first finish in', () => {
    let s = initialState();
    s = play(s, 'lender');
    s = play(s, 'payroll');
    expect(s.lanes.payroll.doneSeq).toBeGreaterThan(s.lanes.lender.doneSeq!);
    s = play(s, 'lender');
    expect(s.lanes.payroll.doneSeq).toBeGreaterThan(s.lanes.lender.doneSeq!);
  });
});

describe('C8: playback can be paused', () => {
  it('advance does nothing while paused', () => {
    let s = initialState();
    s = { ...s, lanes: { ...s.lanes, lender: withPos(s, 'lender', 1) }, focus: 'lender', playing: false };
    expect(advance(s).lanes.lender.pos).toBe(1);
    expect(advance({ ...s, playing: true }).lanes.lender.pos).toBe(2);
  });
});
