// The first screen's player: the recorded browser run, its controls, and the step detail.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  atEnd, blocked, DATES, dateUnlocked, factRunOf, isHandover, LANES, laneById, runOf, RUNS, runSetOf, startDate, withPos,
  type DateId, type LaneId, type State,
} from './model';
import type { StepRecord } from './recording';
import { Chip, CheckList, secs } from './ui';
import { Strip } from './Checklist';

type Props = { s: State; set: Dispatch<SetStateAction<State>> };

export const TICK_MS = 1500;
// Steps with a verdict on screen stay up longer, so a reject can be read before the retry.
export const delayOf = (st: StepRecord | undefined) => (st?.download ? TICK_MS * 2.2 : TICK_MS);
const HANDBACK_MS = 5000;

const verb: Record<string, string> = {
  click: 'Click', fill: 'Type', download: 'Download', wait: 'Wait', handover: 'Hand over', done: 'Done',
  give_up: 'Give up', 'sign-in': 'Sign in', code: 'Enter code', error: 'Error',
};

export function actionText(st: StepRecord) {
  const t = st.target;
  const what = t?.row ? `"${t.text}" in the row "${t.row}"` : t?.text ? `"${t.text}"` : '';
  if (st.action.type === 'wait') return `Wait. Retry on ${st.action.retryOn ?? 'a later date'}.`;
  if (st.action.type === 'handover') return 'Hand the browser to the person';
  if (st.action.type === 'fill') return `Type "${st.action.value ?? ''}" into ${what}`;
  return `${verb[st.action.type] ?? st.action.type}${what ? ` ${what}` : ''}`;
}

const actorName = (st: StepRecord) => (st.actor === 'agent' ? 'Agent' : st.actor === 'person' ? 'You (typed for you in the recording)' : 'Harness');

// Shows the new screenshot over the old one, so a step change never flashes blank.
function Shot({ src, alt }: { src: string; alt: string }) {
  const [pair, setPair] = useState<{ cur: string; prev?: string }>({ cur: src });
  useEffect(() => setPair((p) => (p.cur === src ? p : { cur: src, prev: p.cur })), [src]);
  return (
    <div className="frame-shot">
      {pair.prev && <img src={pair.prev} alt="" aria-hidden width={1100} height={720} />}
      <img key={pair.cur} className="fade-in" src={pair.cur} alt={alt} width={1100} height={720} />
    </div>
  );
}

export function Stage({ s, set }: Props) {
  const lanes = LANES.filter((l) => l.date === s.view);
  const id: LaneId = lanes.some((l) => l.id === s.focus) ? s.focus : lanes[0].id;
  const l = laneById(id);
  const ls = s.lanes[id];
  const r = runOf(s, id);
  const idx = Math.max(0, Math.min(ls.pos, r.steps.length) - 1);
  const st = r.steps[idx];
  const turn = blocked(s, id);
  const [details, setDetails] = useState(false);
  const viewStarted = lanes.some((x) => s.lanes[x.id].started);
  // Something of this date is left to play: a site part-way through, or one not run yet.
  const anyMoving = lanes.some((x) => !s.lanes[x.id].started || !atEnd(s, x.id));

  // Preload the next screenshot so playback stays smooth.
  useEffect(() => {
    const next = r.steps[idx + 1];
    if (next) new Image().src = next.shot;
  }, [r, idx]);

  // At the hand-over the recording had the harness sign in for the person. While playing, the page
  // does the same after a few seconds; "I signed in" does it at once.
  const handBack = () => set((p) => ({ ...p, playing: true, lanes: { ...p.lanes, [id]: { ...p.lanes[id], handedBack: true } } }));
  const handBackRef = useRef(handBack);
  handBackRef.current = handBack;
  useEffect(() => {
    if (!turn || !s.playing) return;
    const t = setTimeout(() => handBackRef.current(), HANDBACK_MS);
    return () => clearTimeout(t);
  }, [turn, s.playing]);

  const setPos = (pos: number) => set((p) => ({ ...p, playing: false, lanes: { ...p.lanes, [id]: withPos(p, id, pos) } }));
  const pick = (o: { run?: number; variant?: boolean }, lane: LaneId = id) =>
    set((p) => {
      const q = { ...p, focus: lane, lanes: { ...p.lanes, [lane]: { ...p.lanes[lane], ...o, run: o.run ?? 1, handedBack: false } } };
      return { ...q, playing: true, lanes: { ...q.lanes, [lane]: withPos(q, lane, 1) } };
    });
  const playPause = () => {
    if (!viewStarted) return set((p) => startDate(p, p.view));
    if (s.playing) return set((p) => ({ ...p, playing: false }));
    if (anyMoving) return set((p) => ({ ...p, playing: true }));
    // Replay the whole date: every lane back to its start, then they play in order again.
    // Facts (what is in the Vault) are untouched.
    set((p) => {
      const lanesOfDate = LANES.filter((x) => x.date === p.view);
      const next = { ...p.lanes };
      for (const x of lanesOfDate) next[x.id] = { ...next[x.id], pos: 0, handedBack: false };
      const q = { ...p, playing: true, focus: lanesOfDate[0].id, lanes: next };
      return { ...q, lanes: { ...q.lanes, [lanesOfDate[0].id]: withPos(q, lanesOfDate[0].id, 1) } };
    });
  };
  const playLabel = !viewStarted ? 'Play' : s.playing ? 'Pause' : anyMoving ? 'Play' : 'Replay';
  const chooseDate = (d: DateId) => set((p) => (LANES.some((x) => x.date === d && p.lanes[x.id].started) ? { ...p, view: d, focus: LANES.find((x) => x.date === d)!.id } : startDate(p, d)));

  const lenderView = s.view === 'jan';
  const fact = factRunOf(s, id);
  const v = st?.download?.verdict;

  return (
    <div className="stage">
      <div className="dates" role="group" aria-label="Simulated date">
        {DATES.map((d) => {
          const open = dateUnlocked(s, d.id);
          return (
            <button key={d.id} className={`date ${s.view === d.id ? 'is-on' : ''}`} disabled={!open} aria-pressed={s.view === d.id}
              title={open ? `Show the ${d.label} run` : d.id === 'feb' ? 'Opens when the Jan 20 run finishes' : 'Opens once the return is prepared'}
              onClick={() => chooseDate(d.id)}>
              <b>{d.label}</b> <span>{d.what}</span>
            </button>
          );
        })}
      </div>

      <div className={`frame ${turn ? 'is-turn' : ''}`}>
        <div className="frame-bar">
          <span className="frame-dots" aria-hidden><i /><i /><i /></span>
          <span className="frame-url">{ls.started ? st.url : `/sites/${l.site}`}</span>
          <span className="frame-rec">{ls.done && !atEnd(s, id) ? 'Replay, Vault unchanged' : s.playing ? 'Playing' : 'Recorded'} · run {r.runIndex} of {RUNS[runSetOf(s, id)].length}</span>
        </div>
        <div className="frame-body" data-lane={id} data-step={ls.started ? st.n : 0}>
          {ls.started ? (
            <Shot src={st.shot} alt={`Mock ${l.siteName} at ${st.url}, step ${st.n}`} />
          ) : (
            <div className="frame-idle" style={{ backgroundImage: `url(${r.steps[0].shot})` }}>
              <button className="btn primary big" onClick={playPause}>Play the {DATES.find((d) => d.id === s.view)!.label} run</button>
            </div>
          )}
          {ls.started && s.playing && !turn && <span key={`${id}-${ls.run}-${ls.pos}`} className="tick" style={{ animationDuration: `${delayOf(st)}ms` }} aria-hidden />}
          {ls.started && !turn && (
            <div className={`caption a-${st.actor}`} aria-live="polite">
              <span className="caption-who">{actorName(st)}</span>
              <span className="caption-what">{actionText(st)}</span>
              {v && <span className={`caption-v v-${v.outcome}`}>Verifier: {v.headline}</span>}
            </div>
          )}
          {turn && isHandover(st) && (
            <div className="turn" role="status">
              <p className="turn-h">Your turn</p>
              <p>{l.siteName} wants a password and a one-time code. The agent stopped and typed nothing.</p>
              <button className="btn primary" onClick={handBack}>I signed in</button>
              <p className="turn-fine">{s.playing ? 'If you wait, the harness signs in for you, as it did in the recording.' : 'Paused.'}</p>
            </div>
          )}
        </div>
      </div>

      <Strip s={s} />
      <div className="controls">
        <div className="ctl-group">
          <button className="btn icon" aria-label="Back one step" disabled={!ls.started || ls.pos <= 1} onClick={() => setPos(ls.pos - 1)}>‹</button>
          <button className="btn play" onClick={playPause}>{playLabel}</button>
          <button className="btn icon" aria-label="Next step" disabled={!ls.started || ls.pos >= r.steps.length || turn} onClick={() => setPos(ls.pos + 1)}>›</button>
          <span className="ctl-step">{ls.started ? `${l.form} · step ${st.n} of ${r.steps.length}` : `${l.form} · not run yet`}</span>
        </div>
        {lenderView && (
          <div className="seg" role="group" aria-label="Lender page">
            <span className="seg-l">Lender page</span>
            <button className={!s.lanes.lender.variant ? 'is-on' : ''} aria-pressed={!s.lanes.lender.variant} onClick={() => pick({ variant: false }, 'lender')}>Dates shown</button>
            <button className={s.lanes.lender.variant ? 'is-on' : ''} aria-pressed={!!s.lanes.lender.variant} onClick={() => pick({ variant: true }, 'lender')}>Dates hidden</button>
          </div>
        )}
      </div>
      <p className="fine frame-fine">
        Recorded in real Chromium, Claude picking each click. Mock sites, made-up household.{' '}
        <button className="linkish" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? 'Hide' : 'Show'} the agent's reasoning</button>
      </p>

      {details && ls.started && (
        <div className="step">
          <div className="step-head">
            <span className="step-n">{l.siteName} (mock) · step {st.n} of {r.steps.length}</span>
            <Chip kind={st.actor === 'agent' ? 'agent' : st.actor === 'person' ? 'person' : 'idle'}>{actorName(st)}</Chip>
          </div>
          {st.why && (
            <p className="step-why"><span className="label">{st.actor === 'agent' ? 'Why, in the agent’s words' : 'What happened'}</span>{st.why}</p>
          )}
          {st.guard && <p className="step-guard"><span className="label">Harness</span>{st.guard}</p>}
          {st.download ? (
            <div className={`step-verdict v-${st.download.verdict.outcome}`}>
              <span className="label">Verifier on {st.download.file}</span>
              <b>{st.download.verdict.headline}</b>
              <CheckList checks={st.download.verdict.checks} />
            </div>
          ) : (
            <p className="step-result"><span className="label">Result</span>{st.result}</p>
          )}
          <p className="step-time">
            {st.modelMs ? <>Model picked this in {secs(st.modelMs)}. </> : null}Step took {secs(st.ms)}. {secs(st.at)} into the run.
          </p>
          {fact && (fact.runIndex !== r.runIndex || !!ls.variant !== !!ls.factVariant) && (
            <p className="callout">
              Replaying a different recording. The checklist and the Vault keep the result of the first one played (
              {ls.factVariant ? 'harder page, ' : ''}run {fact.runIndex}).
            </p>
          )}
          {id === 'lender' && (
            <p className="callout">
              {ls.variant
                ? 'Harder page: same two files, but the list shows no dates. Built to test the reject-and-retry loop.'
                : `On the normal page the list shows when each 1098 was posted, and the agent took the 2026 one first in ${
                    RUNS.lender.filter((x) => x.steps.find((q) => q.download)?.download?.verdict.outcome !== 'reject').length
                  } of ${RUNS.lender.length} runs, so the verifier had nothing to catch.`}
            </p>
          )}
          <div className="picker" role="group" aria-label="Which recorded run">
            <span className="muted">Recorded run</span>
            {RUNS[runSetOf(s, id)].map((x) => (
              <button key={x.runId} className={`pill ${x.runIndex === r.runIndex ? 'is-on' : ''}`} aria-pressed={x.runIndex === r.runIndex} onClick={() => pick({ run: x.runIndex, variant: ls.variant })}>
                {x.runIndex}
              </button>
            ))}
            <span className="muted">· {secs(r.totalMs)} total · {r.model}</span>
          </div>
        </div>
      )}
    </div>
  );
}
