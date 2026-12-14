import type { Dispatch, SetStateAction } from 'react';
import { cardOf, docRow, returnRow, type State } from './model';
import { DOCS } from '../verifier/household';
import request from '../../data/cpa-request.json';
import { Chip, type ChipKind } from './ui';

type Props = { s: State; set: Dispatch<SetStateAction<State>> };
type CpaState = 'Done' | 'Waiting' | 'Needs a person' | 'Agent working' | 'Stale' | 'Prepared';

const KIND: Record<CpaState, ChipKind> = {
  Done: 'done',
  Waiting: 'wait',
  'Needs a person': 'turn',
  'Agent working': 'busy',
  Stale: 'fail',
  Prepared: 'review',
};

export function Cpa({ s, set }: Props) {
  const rows: { name: string; state: CpaState; note: string }[] = [
    { name: '2025 federal return', state: 'Done', note: 'Uploaded by the household last year.' },
  ];
  for (const d of DOCS) {
    const v = docRow(s, d.docId);
    let state: CpaState;
    let note = v.note;
    if (v.status === 'Needs CPA') {
      state = 'Needs a person';
      note = 'In the Vault. Basis is blank on sales of coins bought before 2026. Your OK is needed on the drafted request below.';
    } else if (d.docId === '1099da' && v.status === 'Waiting') {
      state = 'Waiting';
      note = 'Request sent. Waiting on the household\u2019s purchase records.';
    } else if (v.status === 'Done') state = 'Done';
    else if (v.status === 'Waiting') {
      state = 'Waiting';
      note = `On the brokerage: 2026 forms post mid-February. ${v.note}`;
    }
    else if (v.status === 'Review') {
      state = 'Needs a person';
      note = 'Fetched and checked. Waiting on the household to approve it.';
    } else if (v.status === 'Your turn') {
      state = 'Needs a person';
      note = 'The household has to sign in at the payroll site.';
    } else if (v.status === 'Declined' || v.status === 'Failed') {
      state = 'Needs a person';
    } else if (v.status === 'To fetch') {
      state = 'Waiting';
      note = 'Not fetched yet. The agent gets it on the next run.';
    } else state = 'Agent working';
    rows.push({ name: d.row, state, note });
  }
  rows.push({ name: 'CoinTracker tax report', state: 'Done', note: 'Synced (mock figures).' });
  const ret = returnRow(s);
  const retState: CpaState = ret.status === 'Stale' ? 'Stale' : ret.status === 'Prepared' ? 'Prepared' : 'Waiting';

  const showRequest = !!cardOf(s, 'exchange');

  return (
    <div className="cpa">
      <ul className="rows">
        {rows.map((r) => (
          <li key={r.name} className="row">
            <span className="row-name">{r.name}</span>
            <Chip kind={KIND[r.state]}>{r.state}</Chip>
            <span className="row-note">{r.note}</span>
          </li>
        ))}
        <li className={`row row-return ${retState === 'Stale' ? 'is-stale' : ''}`}>
          <span className="row-name">Prepared return</span>
          <Chip kind={KIND[retState]}>{retState === 'Stale' ? 'Stale' : retState}</Chip>
          <span className="row-note">{ret.note}</span>
        </li>
      </ul>

      {showRequest ? (
        <article className="draft" aria-label="Drafted missing-information request">
          <header>
            <h3>Missing-information request</h3>
            <Chip kind={s.request === 'sent' ? 'done' : s.request === 'held' ? 'idle' : 'turn'}>
              {s.request === 'sent' ? 'Sent' : s.request === 'held' ? 'Held' : 'Waiting for your OK'}
            </Chip>
          </header>
          <p className="fine">
            Drafted by Claude ({request.by}) from the verifier's 1099-DA findings, generated beforehand and saved, not live. It goes to the
            household only after the CPA approves it.
          </p>
          <blockquote className="draft-text">{request.text}</blockquote>
          {s.request === 'draft' ? (
            <div className="card-actions">
              <button className="btn primary" onClick={() => set((p) => ({ ...p, request: 'sent' }))}>Approve and send</button>
              <button className="btn" onClick={() => set((p) => ({ ...p, request: 'held' }))}>Hold</button>
            </div>
          ) : (
            <p className="fine">
              {s.request === 'sent' ? 'Marked as sent. Nothing leaves this page.' : 'Held. The household sees nothing.'}{' '}
              {s.basis !== 'resolved' && (
                <button className="linkish" onClick={() => set((p) => ({ ...p, request: 'draft' }))}>Undo</button>
              )}
            </p>
          )}
          {s.request === 'sent' && (
            s.basis === 'resolved' ? (
              <p className="fine">Basis settled (simulated). The return can be prepared.</p>
            ) : (
              <div className="resolve">
                <p className="fine">
                  Simulated: in a real season this waits days on the household. Here you play the CPA receiving their purchase records
                  and checking them against the report lots.
                </p>
                <button className="btn primary" onClick={() => set((p) => ({ ...p, basis: 'resolved' }))}>
                  Records received: mark basis settled
                </button>
              </div>
            )
          )}
        </article>
      ) : (
        <p className="empty">When the 1099-DA comes back with blank basis, a drafted request to the household shows up here for the CPA's OK.</p>
      )}
    </div>
  );
}
