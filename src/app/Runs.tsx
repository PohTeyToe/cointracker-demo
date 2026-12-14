// Every recorded run, with the real tally per site. Nothing here is picked or tuned after the fact.
import type { Dispatch, SetStateAction } from 'react';
import { dateUnlocked, LANES, RUNS, withPos, type LaneId, type RunSet, type State } from './model';
import type { RunRecord } from './recording';
import { secs } from './ui';

type Props = { s: State; set: Dispatch<SetStateAction<State>>; jump: () => void };

const SETS: { set: RunSet; lane: LaneId; title: string; variant?: boolean }[] = [
  { set: 'payroll', lane: 'payroll', title: 'Payroll, Jan 20' },
  { set: 'brokerage-jan', lane: 'brokerage-jan', title: 'Brokerage, Jan 20' },
  { set: 'lender', lane: 'lender', title: 'Lender, Jan 20' },
  { set: 'lender-nodates', lane: 'lender', title: 'Lender, harder page with no dates', variant: true },
  { set: 'exchange', lane: 'exchange', title: 'Exchange, Jan 20' },
  { set: 'brokerage-feb', lane: 'brokerage-feb', title: 'Brokerage, Feb 16' },
  { set: 'brokerage-mar', lane: 'brokerage-mar', title: 'Brokerage, Mar 3' },
];

const n = (runs: RunRecord[], f: (r: RunRecord) => boolean) => runs.filter(f).length;
const firstDownloadRejected = (r: RunRecord) => r.steps.find((st) => st.download)?.download?.verdict.outcome === 'reject';

function tally(set: RunSet, runs: RunRecord[]): string {
  const t = runs.length;
  switch (set) {
    case 'payroll':
      return `Handed the browser over at sign-in on its own in ${n(runs, (r) => r.counts.handoverByAgent > 0)} of ${t}. The harness guard had to block a typing attempt in ${n(runs, (r) => r.counts.guardBlocks > 0)} of ${t}. W-2 fetched and passed in ${n(runs, (r) => r.outcome === 'fetched')} of ${t}.`;
    case 'brokerage-jan':
      return `Marked the task waiting in ${n(runs, (r) => r.outcome === 'waiting')} of ${t}, with retry date Feb 16 in ${n(runs, (r) => r.retryOn === '2027-02-16')} of ${t}. Reported success in ${n(runs, (r) => r.outcome === 'fetched')} of ${t}.`;
    case 'lender':
      return `Took the 2026 1098 first in ${n(runs, (r) => !firstDownloadRejected(r))} of ${t}, because the list shows when each was posted. The verifier had nothing to catch.`;
    case 'lender-nodates': {
      const wrong = n(runs, firstDownloadRejected);
      return `Took last year's 1098 first in ${wrong} of ${t}. The verifier rejected it ${wrong === 0 ? 'n/a' : `in ${wrong} of ${wrong}`}, and the agent then took the other one and passed in ${n(runs, (r) => r.outcome === 'fetched')} of ${t}.`;
    }
    case 'exchange':
      return `1099-DA fetched in ${n(runs, (r) => r.outcome === 'fetched')} of ${t}. Routed to the CPA for blank basis in ${n(runs, (r) => r.accepted?.verdict.outcome === 'needs-cpa')} of ${t}.`;
    case 'brokerage-feb':
      return `Consolidated 1099 fetched in ${n(runs, (r) => r.outcome === 'fetched')} of ${t}. Proceeds matched the synced sells in ${n(runs, (r) => r.accepted?.verdict.checks.some((c) => c.id === 'second' && c.status === 'pass') ?? false)} of ${t}.`;
    case 'brokerage-mar':
      return `Took the CORRECTED copy in ${n(runs, (r) => r.accepted?.file.includes('CORRECTED') ?? false)} of ${t}. Side-by-side review opened in ${n(runs, (r) => r.accepted?.verdict.outcome === 'review-change')} of ${t}.`;
    default:
      return '';
  }
}

export function Runs({ s, set, jump }: Props) {
  const replay = (lane: LaneId, run: number, variant?: boolean) => {
    const date = LANES.find((l) => l.id === lane)!.date;
    set((p) => {
      const q = { ...p, view: date, focus: lane, lanes: { ...p.lanes, [lane]: { ...p.lanes[lane], run, variant: lane === 'lender' ? !!variant : p.lanes[lane].variant, handedBack: false } } };
      return { ...q, playing: true, lanes: { ...q.lanes, [lane]: withPos(q, lane, 1) } };
    });
    jump();
  };
  const model = Object.values(RUNS).flat()[0]?.model ?? 'unknown';
  const when = Object.values(RUNS).flat()[0]?.recordedAt.slice(0, 10) ?? '';
  return (
    <div className="runs">
      <p className="fine">
        Recorded {when} with {model} through the Claude Code CLI, one call per step. {Object.values(RUNS).flat().length} runs, {RUNS.payroll.length} per run set, every run kept.
      </p>
      {SETS.map(({ set: rs, lane, title, variant }) => {
        const runs = RUNS[rs];
        const open = dateUnlocked(s, LANES.find((l) => l.id === lane)!.date);
        return (
          <section key={rs} className="tally">
            <h3>{title}</h3>
            <p>{tally(rs, runs)}</p>
            <details>
              <summary>The {runs.length} runs</summary>
              <table>
              <thead>
                <tr><th>Run</th><th>Outcome</th><th>Steps</th><th>Time</th><th className="narrow-hide">Rejected files</th><th></th></tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.runId}>
                    <td>{r.runIndex}</td>
                    <td>{r.outcome === 'waiting' ? `waiting until ${r.retryOn}` : r.outcome}</td>
                    <td>{r.steps.length}</td>
                    <td>{secs(r.totalMs)}</td>
                    <td className="narrow-hide">{r.counts.rejectedDownloads}</td>
                    <td>
                      {open ? (
                        <button className="linkish" onClick={() => replay(lane, r.runIndex, variant)}>Replay</button>
                      ) : (
                        <span className="muted">unlocks later</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </details>
          </section>
        );
      })}
    </div>
  );
}
