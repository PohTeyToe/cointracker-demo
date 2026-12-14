import { useState, type Dispatch, type SetStateAction } from 'react';
import { cardOf, factRunOf, LANES, laneById, type CardState, type LaneId, type State } from './model';
import { BOX_LABELS, GAP_TEXT } from '../verifier/verify';
import { docById } from '../verifier/household';
import { Chip, CheckList, usd } from './ui';

type Props = { s: State; set: Dispatch<SetStateAction<State>> };

export function Review({ s, set }: Props) {
  // Waiting cards first; decided ones after, folded.
  // Waiting cards first, then decided ones; newest first within each, by the order the lanes finished.
  const ids = LANES.filter((l) => cardOf(s, l.id)).map((l) => l.id);
  const decided = (id: LaneId) => Number(cardOf(s, id) !== 'pending');
  ids.sort((a, b) => decided(a) - decided(b) || (s.lanes[b].doneSeq ?? 0) - (s.lanes[a].doneSeq ?? 0));
  if (!ids.length)
    return <p className="empty">Nothing to review yet. Each file the agent fetches lands here, checked, and waits for your yes.</p>;
  return (
    <div className="cards">
      {ids.map((id) => (
        <Card key={id} id={id} s={s} set={set} />
      ))}
    </div>
  );
}

const DECLINE_REASONS = ['Wrong person', 'Wrong year', 'Not the form I meant', 'Something else'];

function Card({ id, s, set }: { id: LaneId; s: State; set: Props['set'] }) {
  const r = factRunOf(s, id)!;
  const l = laneById(id);
  const c = cardOf(s, id)!;
  const [declining, setDeclining] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [why, setWhy] = useState('');
  if (!r.accepted) return null;
  const { verdict, form, file } = r.accepted;
  const doc = docById(l.docId);
  const dlStep = r.steps.find((st) => st.download && st.download.file === file && st.download.verdict.outcome !== 'reject') ?? r.steps[r.steps.length - 1];
  const rejected = r.steps.filter((st) => st.download?.verdict.outcome === 'reject');
  const labels = form.formType ? BOX_LABELS[form.formType] : {};
  const decide = (v: CardState) => {
    setDeclining(false);
    setWhy('');
    set((p) => ({ ...p, cards: { ...p.cards, [id]: v } }));
  };
  const isChange = verdict.outcome === 'review-change';
  const second = verdict.checks.find((c) => c.id === 'second');
  const decided = c !== 'pending';
  const showBody = !decided || expanded;

  return (
    <article id={`card-${id}`} className={`card ${c === 'approved' ? 'is-approved' : ''}`} aria-label={`Approval card: ${doc.row}`}>
      <header className="card-head">
        <div>
          <h3>{isChange ? 'CORRECTED 1099-B from your brokerage' : doc.row}</h3>
          <p className="muted">
            {file} &middot; fetched from {l.siteName} (mock) on {r.asof}
            {decided && (
              <>
                {' '}&middot;{' '}
                <button className="linkish" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                  {expanded ? 'Hide details' : 'Show details'}
                </button>
              </>
            )}
          </p>
        </div>
        {c === 'approved' ? <Chip kind="done">In Vault</Chip> : typeof c === 'object' ? <Chip kind="fail">Declined</Chip> : verdict.outcome === 'needs-cpa' ? <Chip kind="cpa">Needs CPA</Chip> : <Chip kind="review">Waiting for you</Chip>}
      </header>

      {showBody && (
      <div className="card-body">
        <figure className="card-shot">
          <a href={dlStep.shot} target="_blank" rel="noreferrer">
            <img src={dlStep.shot} alt={`Where the agent found it on ${l.siteName}`} loading="lazy" />
          </a>
          <figcaption>Where it was found: mock site, step {dlStep.n}, the clicked link outlined. Opens full size.</figcaption>
        </figure>

        <div className="card-main">
          <p className={`verdict v-${verdict.outcome}`}>{verdict.headline}</p>

          {isChange ? (
            <table className="sxs">
              <caption>Approved copy vs incoming CORRECTED copy</caption>
              <thead>
                <tr><th>Box</th><th>In your Vault (Feb 16)</th><th>Incoming (Mar 2)</th></tr>
              </thead>
              <tbody>
                {Object.keys(form.boxes).sort().map((k) => {
                  const ch = verdict.changes.find((x) => x.box === k);
                  return (
                    <tr key={k} className={ch ? 'changed' : ''}>
                      <th scope="row">{labels[k] ?? `Box ${k}`}</th>
                      <td>{usd(ch ? ch.before : form.boxes[k])}</td>
                      <td>{usd(form.boxes[k])}{ch ? <span className="delta"> changed</span> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <dl className="fields">
              <div><dt>Form</dt><dd>{form.formType} &middot; tax year {form.taxYear}</dd></div>
              <div><dt>Issuer</dt><dd>{form.payer}</dd></div>
              <div><dt>Made out to</dt><dd>{form.recipient}</dd></div>
              {Object.entries(form.boxes).map(([k, v]) => (
                <div key={k}><dt>{labels[k] ?? `Box ${k}`}</dt><dd>{usd(v)}</dd></div>
              ))}
            </dl>
          )}

          {second && (
            <p className={`second s-${second.status}`}>
              <span className="label">Second source{second.status === 'pass' ? ': matches' : second.status === 'flag' ? ': disagrees' : ''}</span>
              {second.detail}
            </p>
          )}

          {verdict.basisGaps.length > 0 && (
            <table className="gaps">
              <caption>Basis left blank on the 1099-DA, with the CoinTracker report figure beside it (mock). The figure is for the CPA, not used.</caption>
              <thead>
                <tr><th>Sale</th><th>Bought</th><th>Proceeds</th><th>Basis on 1099-DA</th><th>CoinTracker report</th><th>Why blank</th></tr>
              </thead>
              <tbody>
                {verdict.basisGaps.map((g, i) => (
                  <tr key={i}>
                    <td data-label="Sale">{g.units} {g.asset}</td>
                    <td data-label="Bought">{g.acquired}</td>
                    <td data-label="Proceeds">{usd(g.proceeds)}</td>
                    <td data-label="Basis on 1099-DA" className="blank">blank</td>
                    <td data-label="CoinTracker report">{g.report ? usd(g.report.basis) : 'not in report'}</td>
                    <td data-label="Why blank" className="why">{GAP_TEXT[g.why]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <details className="card-checks" open={verdict.outcome !== 'accept'}>
            <summary>Checks ({verdict.checks.length})</summary>
            <CheckList checks={verdict.checks} />
          </details>

          {rejected.length > 0 && (
            <p className="fine">
              Before this, the agent downloaded {rejected.length === 1 ? 'one file' : `${rejected.length} files`} the verifier rejected:{' '}
              {rejected.map((st) => st.download!.verdict.headline).join('; ')}. It went back and took the other one.
            </p>
          )}

          {c === 'pending' && !declining && (
            <div className="card-actions">
              <button className="btn primary" onClick={() => decide('approved')}>
                {isChange ? 'Approve the swap' : 'Approve'}
              </button>
              <button className="btn" onClick={() => setDeclining(true)}>Decline</button>
            </div>
          )}
          {c === 'pending' && declining && (
            <form
              className="decline"
              onSubmit={(e) => {
                e.preventDefault();
                if (why) decide({ declined: why });
              }}
            >
              <fieldset>
                <legend>Why? (The next run would start from your reason. In this demo it is only recorded.)</legend>
                {DECLINE_REASONS.map((d) => (
                  <label key={d}>
                    <input type="radio" name={`why-${id}`} value={d} checked={why === d} onChange={() => setWhy(d)} /> {d}
                  </label>
                ))}
              </fieldset>
              <div className="card-actions">
                <button className="btn primary" type="submit" disabled={!why}>Decline</button>
                <button className="btn" type="button" onClick={() => setDeclining(false)}>Cancel</button>
              </div>
            </form>
          )}
          {typeof c === 'object' && (
            <p className="fine">
              Declined: {c.declined}. Nothing was added to the Vault.{' '}
              <button className="linkish" onClick={() => decide('pending')}>Undo</button>
            </p>
          )}
          {c === 'approved' && <p className="fine">Added to the Vault{isChange ? ' in place of the Feb 16 copy. The CPA sees the change.' : '.'}</p>}
        </div>
      </div>
      )}
    </article>
  );
}
