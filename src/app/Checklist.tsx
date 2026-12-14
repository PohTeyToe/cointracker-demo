// The household's checklist, laid out like the card on Nino's public filing page, filled by the run.
import type { Dispatch, SetStateAction } from 'react';
import { docRow, factRunOf, LANES, returnRow, type LaneId, type RowView, type State } from './model';
import { DOCS, HOUSEHOLD, type DocId } from '../verifier/household';
import { smooth } from './ui';

type Props = { s: State; set: Dispatch<SetStateAction<State>>; hint: string };

type Mark = 'todo' | 'busy' | 'turn' | 'wait' | 'check' | 'cpa' | 'done' | 'fail';

function mark(v: RowView): { m: Mark; text: string } {
  switch (v.status) {
    case 'Done': return { m: 'done', text: 'In Vault' };
    case 'To fetch': return { m: 'todo', text: 'To fetch' };
    case 'Fetching': return { m: 'busy', text: 'Agent fetching' };
    case 'Your turn': return { m: 'turn', text: 'Your turn: sign in' };
    case 'Waiting': return { m: 'wait', text: v.owner === 'Agent' ? v.note.replace('Not posted yet. ', 'Not posted. ').replace(/\.$/, '') : 'CPA asked for records' };
    case 'Review': return { m: 'check', text: 'Checked, needs your yes' };
    case 'Needs CPA': return { m: 'cpa', text: 'Blank basis, with the CPA' };
    default: return { m: 'fail', text: v.status };
  }
}

function Icon({ m }: { m: Mark }) {
  return (
    <span className={`mk mk-${m}`} aria-hidden>
      {m === 'done' && (
        <svg viewBox="0 0 20 20"><path d="M5.5 10.5l3 3 6-7" /></svg>
      )}
      {m === 'turn' && '!'}
    </span>
  );
}

// The lane a document row points at: the latest one that has run, else the first.
const laneFor = (s: State, doc: DocId): LaneId => {
  const ls = LANES.filter((l) => l.docId === doc);
  return ([...ls].reverse().find((l) => s.lanes[l.id].started) ?? ls[0]).id;
};

// Phone width: the same four rows as a strip under the browser, so the ticking stays on screen.
export function Strip({ s }: { s: State }) {
  return (
    <ul className="strip" aria-hidden>
      {DOCS.map((d) => {
        const { m } = mark(docRow(s, d.docId));
        return (
          <li key={d.docId} className={`is-${m}`}>
            <Icon m={m} />
            {d.formType}
          </li>
        );
      })}
    </ul>
  );
}

export function Checklist({ s, set, hint }: Props) {
  const rows = DOCS.map((d) => ({ d, v: docRow(s, d.docId), lane: laneFor(s, d.docId) }));
  // In the Vault = approved, even while the CPA still has a question about it (the 1099-DA basis).
  const inVault = HOUSEHOLD.inVault.length + DOCS.filter((d) => LANES.some((l) => l.docId === d.docId && s.lanes[l.id].done && s.cards[l.id] === 'approved')).length;
  const ret = returnRow(s);
  const focusLane = (lane: LaneId) => {
    const date = LANES.find((l) => l.id === lane)!.date;
    if (!s.lanes[lane].started) return;
    set((p) => ({ ...p, view: date, focus: lane }));
  };
  const toCard = (lane: LaneId) => document.getElementById(`card-${lane}`)?.scrollIntoView({ behavior: smooth(), block: 'start' });

  return (
    <aside className="nino" aria-label="Filing checklist">
      <header className="nino-head">
        <p className="nino-year">{HOUSEHOLD.taxYear}</p>
        <p className="nino-sub">{HOUSEHOLD.household.replace(/^The /, '')} · federal return</p>
        <span className="nino-count" aria-live="polite"><b key={inVault} className="bump">{inVault}</b> of {rows.length + HOUSEHOLD.inVault.length} documents</span>
      </header>
      <ul className="nino-rows">
        <li className="nino-row"><Icon m="done" /><span className="nr-name">{HOUSEHOLD.inVault[0].row}</span><span className="nr-st">In Vault</span></li>
        {rows.map(({ d, v, lane }) => {
          const { m, text } = mark(v);
          const active = s.focus === lane && s.lanes[lane].started && m !== 'done';
          const run = factRunOf(s, lane);
          return (
            <li key={d.docId} className={`nino-row is-${m} ${active ? 'is-active' : ''}`}>
              <Icon m={m} />
              <button className="nr-name" onClick={() => focusLane(lane)} disabled={!s.lanes[lane].started} title={s.lanes[lane].started ? 'Show this site in the browser' : undefined}>
                {d.row}
              </button>
              {m === 'check' ? (
                <button className="nr-st linkish" onClick={() => toCard(lane)}>{text}</button>
              ) : (
                <span className="nr-st">{text}</span>
              )}
              {run?.counts.rejectedDownloads ? <span className="nr-note">Verifier rejected {run.counts.rejectedDownloads} wrong file first</span> : null}
            </li>
          );
        })}
        {HOUSEHOLD.inVault.slice(1).map((x) => (
          <li key={x.row} className="nino-row"><Icon m="done" /><span className="nr-name">{x.row}</span><span className="nr-st">In Vault</span></li>
        ))}
      </ul>
      <footer className="nino-foot">
        <p className="nino-ret"><b>Your return</b> <span className={`ret ret-${ret.status.toLowerCase()}`}>{ret.status}</span></p>
        <p className="ret-note">{ret.note}</p>
        <p className="nino-hint" role="status">{hint}</p>
      </footer>
    </aside>
  );
}
