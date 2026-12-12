import type { Dispatch, SetStateAction } from 'react';
import { atEnd, blocked, factRunOf, isHandover, LANES, laneById, runOf, RUNS, runSetOf, withPos, type LaneId, type State } from './model';
import type { StepRecord } from './recording';
import { Chip, CheckList, secs } from './ui';

type Props = { s: State; set: Dispatch<SetStateAction<State>> };

export function Replay({ s, set }: Props) {
  const lanes = LANES.filter((l) => l.date === s.view);
  const focus = lanes.some((l) => l.id === s.focus) ? s.focus : lanes[0].id;
  return (
    <div className="replay">
      <div className="lanes" role="tablist" aria-label="Sites in this run">
        {lanes.map((l) => (
          <LaneTab key={l.id} id={l.id} s={s} active={l.id === focus} onClick={() => set((p) => ({ ...p, focus: l.id }))} />
        ))}
      </div>
      <StepViewer id={focus} s={s} set={set} />
    </div>
  );
}

function laneStatus(s: State, id: LaneId) {
  const ls = s.lanes[id];
  if (!ls.started) return <Chip kind="idle">Not run</Chip>;
  if (blocked(s, id)) return <Chip kind="turn">Your turn</Chip>;
  if (!ls.done) return <Chip kind="busy">{s.playing ? 'Running' : 'Paused'}</Chip>;
  // Once a lane has run, its chip shows the fact, whatever step is on screen.
  const r = factRunOf(s, id)!;
  if (r.outcome === 'waiting') return <Chip kind="wait">Waiting</Chip>;
  if (r.accepted?.verdict.outcome === 'needs-cpa') return <Chip kind="cpa">Needs CPA</Chip>;
  if (r.accepted) return <Chip kind="review">To review</Chip>;
  return <Chip kind="fail">{r.outcome}</Chip>;
}

function LaneTab({ id, s, active, onClick }: { id: LaneId; s: State; active: boolean; onClick: () => void }) {
  const l = laneById(id);
  const r = runOf(s, id);
  const pos = s.lanes[id].pos;
  return (
    <button role="tab" aria-selected={active} className={`lane ${active ? 'is-active' : ''}`} onClick={onClick}>
      <span className="lane-top">
        <span className="lane-form">{l.form}</span>
        {laneStatus(s, id)}
      </span>
      <span className="lane-site">{l.siteName} <em>mock</em></span>
      <span className="dots" aria-hidden>
        {r?.steps.map((st, i) => (
          <i key={i} className={`dot ${i < pos ? 'on' : ''} ${st.actor} ${st.download ? (st.download.verdict.outcome === 'reject' ? 'rej' : 'dl') : ''}`} />
        ))}
      </span>
    </button>
  );
}

const verb: Record<string, string> = {
  click: 'Click',
  fill: 'Type',
  download: 'Download',
  wait: 'Wait',
  handover: 'Hand over',
  done: 'Done',
  give_up: 'Give up',
  'sign-in': 'Sign in',
  code: 'Enter code',
  error: 'Error',
};

function actionText(st: StepRecord) {
  const t = st.target;
  const what = t?.row ? `"${t.text}" in the row "${t.row}"` : t?.text ? `"${t.text}"` : '';
  if (st.action.type === 'wait') return `Wait. Retry on ${st.action.retryOn ?? 'a later date'}.`;
  if (st.action.type === 'fill') return `Type "${st.action.value ?? ''}" into ${what}`;
  return `${verb[st.action.type] ?? st.action.type}${what ? ` ${what}` : ''}`;
}

function StepViewer({ id, s, set }: { id: LaneId; s: State; set: Props['set'] }) {
  const ls = s.lanes[id];
  const r = runOf(s, id);
  const l = laneById(id);
  if (!r) return <p className="muted">No recording for this lane.</p>;
  const idx = Math.max(0, Math.min(ls.pos, r.steps.length) - 1);
  const st = r.steps[idx];
  // Choosing a recording plays it; stepping by hand pauses playback so the screen holds still.
  const pick = (o: { run?: number; variant?: boolean }) =>
    set((p) => {
      const q = { ...p, lanes: { ...p.lanes, [id]: { ...p.lanes[id], ...o, run: o.run ?? 1, handedBack: false } } };
      return { ...q, playing: true, lanes: { ...q.lanes, [id]: withPos(q, id, 1) } };
    });
  const setPos = (pos: number) => set((p) => ({ ...p, playing: false, lanes: { ...p.lanes, [id]: withPos(p, id, pos) } }));
  const fact = factRunOf(s, id);

  if (!ls.started)
    return (
      <div className="viewer viewer-empty">
        <p>
          This lane hasn't run yet. Press <b>{s.view === 'jan' ? 'Run the checklist' : 'Run'}</b> above, or{' '}
          <button className="linkish" onClick={() => setPos(1)}>step through it by hand</button>.
        </p>
      </div>
    );

  const turn = blocked(s, id);
  return (
    <div className="viewer">
      <a className="shot" href={st.shot} target="_blank" rel="noreferrer" title="Open the screenshot full size">
        <img src={st.shot} alt={`Screenshot of the mock ${l.siteName} at ${st.url}, step ${st.n}`} width={1100} height={720} />
        <span className="shot-tag">Mock site &middot; {st.url} &middot; tap to enlarge</span>
      </a>
      <div className="step">
        <div className="step-head">
          <span className="step-n">Step {st.n} of {r.steps.length}</span>
          <Chip kind={st.actor === 'agent' ? 'agent' : st.actor === 'person' ? 'person' : 'idle'}>
            {st.actor === 'agent' ? 'Agent' : st.actor === 'person' ? 'Person (harness stand-in)' : 'Harness'}
          </Chip>
        </div>
        <p className="step-action">{actionText(st)}</p>
        {st.why && (
          <p className="step-why">
            <span className="label">{st.actor === 'agent' ? 'Why, in the agent’s words' : 'What happened'}</span>
            {st.why}
          </p>
        )}
        {st.guard && <p className="step-guard"><span className="label">Harness</span>{st.guard}</p>}
        {st.download && (
          <div className={`step-verdict v-${st.download.verdict.outcome}`}>
            <span className="label">Verifier on {st.download.file}</span>
            <b>{st.download.verdict.headline}</b>
            <CheckList checks={st.download.verdict.checks} />
          </div>
        )}
        {!st.download && <p className="step-result"><span className="label">Result</span>{st.result}</p>}
        <p className="step-time">
          {st.modelMs ? <>Model picked this in {secs(st.modelMs)}. </> : null}Step took {secs(st.ms)}. {secs(st.at)} into the run.
        </p>

        {turn && isHandover(st) && (
          <div className="your-turn" role="status">
            <h4>Your turn</h4>
            <p>
              {l.siteName} is asking you to sign in: a password on this screen, then a one-time code. The agent stopped and typed
              nothing. In a real product you would sign in yourself in this browser, then hand it back.
            </p>
            <button className="btn primary" onClick={() => set((p) => ({ ...p, playing: true, lanes: { ...p.lanes, [id]: { ...p.lanes[id], handedBack: true } } }))}>
              I signed in
            </button>
            <p className="fine">In the recording, the harness typed the mock sign-in for you, and it is labelled as such.</p>
          </div>
        )}

        <div className="step-nav">
          <button className="btn" disabled={ls.pos <= 1} onClick={() => setPos(ls.pos - 1)}>Back</button>
          <button className="btn" disabled={ls.pos >= r.steps.length || turn} onClick={() => setPos(ls.pos + 1)}>Next step</button>
          {ls.pos < r.steps.length && !turn && (
            <button className="linkish" onClick={() => setPos(r.steps.findIndex((x, i) => i >= ls.pos && isHandover(x)) + 1 || r.steps.length)}>Skip ahead</button>
          )}
        </div>

        {fact && (fact.runIndex !== r.runIndex || !!ls.variant !== !!ls.factVariant) && (
          <p className="callout">
            Replaying a different recording. The checklist and the Vault keep the result of the first one played (
            {ls.factVariant ? 'harder page, ' : ''}run {fact.runIndex}).
          </p>
        )}

        {atEnd(s, id) && id === 'lender' && !ls.variant && (
          <p className="callout">
            On this page the list shows when each 1098 was posted, and the agent took the 2026 one first in{' '}
            {RUNS.lender.filter((x) => x.steps.find((st) => st.download)?.download?.verdict.outcome !== 'reject').length} of{' '}
            {RUNS.lender.length} runs, so the verifier had nothing to catch.{' '}
            <button className="linkish" onClick={() => pick({ variant: true })}>Replay the harder page, where nothing tells the two apart</button>
          </p>
        )}
        {id === 'lender' && ls.variant && (
          <p className="callout">
            Harder page: same two files, but the list shows no dates. Built to test the reject-and-retry loop.{' '}
            <button className="linkish" onClick={() => pick({ variant: false })}>Back to the normal page</button>
          </p>
        )}

        <div className="picker" role="group" aria-label="Which recorded run">
          <span className="muted">Recorded run</span>
          {RUNS[runSetOf(s, id)].map((x) => (
            <button key={x.runId} className={`pill ${x.runIndex === r.runIndex ? 'is-on' : ''}`} aria-pressed={x.runIndex === r.runIndex} onClick={() => pick({ run: x.runIndex })}>
              {x.runIndex}
            </button>
          ))}
          <span className="muted">&middot; {secs(r.totalMs)} total &middot; {r.model}</span>
        </div>
      </div>
    </div>
  );
}
