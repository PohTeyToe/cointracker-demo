import { useEffect, useRef, useState } from 'react';
import './app.css';
import {
  advance, allInVault, atEnd, basisOpen, blocked, cardOf, DATES, dateUnlocked, docRow, done, initialState, LANES, returnRow, RUNS, today, withPos,
  type DateId, type LaneId, type State,
} from './model';
import { DOCS, HOUSEHOLD } from '../verifier/household';
import sources from '../../data/public-sources.json';
import { Replay } from './Replay';
import { Review } from './Review';
import { Cpa } from './Cpa';
import { BreakIt } from './BreakIt';
import { Runs } from './Runs';
import { Chip, type ChipKind } from './ui';

const TICK_MS = 1300;
export const REPO = 'https://github.com/PohTeyToe/cointracker-demo';

const STATUS_KIND: Record<string, ChipKind> = {
  Done: 'done', 'To fetch': 'idle', Fetching: 'busy', 'Your turn': 'turn', Waiting: 'wait', Review: 'review',
  'Needs CPA': 'cpa', Declined: 'fail', Failed: 'fail', Stale: 'fail', Prepared: 'review',
};
const OWNER_KIND: Record<string, ChipKind> = { Household: 'household', Agent: 'agent', CPA: 'cpaOwner' };

function nextHint(s: State): string {
  const jan = LANES.filter((l) => l.date === 'jan');
  if (!jan.some((l) => s.lanes[l.id].started)) return 'Press Run the checklist. Four sites, one agent, recorded beforehand.';
  if (jan.some((l) => !done(s, l.id) && blocked(s, l.id))) return 'The payroll site wants you to sign in. It is your turn in the payroll lane.';
  if (!jan.every((l) => done(s, l.id))) return s.playing ? 'The agent is working through the four sites.' : 'Paused. Press Resume, or step through a lane by hand.';
  if (!s.lanes['brokerage-feb'].started) return 'Approve or decline the fetched files below. The brokerage form is not out yet: run Feb 16.';
  if (!done(s, 'brokerage-feb')) return 'Feb 16: the retry is running.';
  if (!allInVault(s)) return 'Approve the files waiting below. Once all four are in the Vault, the CPA can prepare the return.';
  if (basisOpen(s))
    return s.request === 'sent'
      ? 'The CPA asked the household for purchase records. In the CPA view, mark the basis settled (simulated reply).'
      : 'One thing left before the return: the blank 1099-DA basis. The CPA approves the drafted request in the CPA view.';
  if (!s.lanes['brokerage-mar'].started) return 'The return is prepared. Run Mar 3.';
  if (!done(s, 'brokerage-mar')) return 'Mar 3: the agent is checking the brokerage again.';
  if (cardOf(s, 'brokerage-mar') === 'pending') return 'A CORRECTED 1099 arrived. Compare it side by side below.';
  return 'That is the season. Try to break the verifier, or replay any of the recorded runs.';
}

export default function App() {
  const [s, set] = useState<State>(initialState);
  const runRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!s.playing) return;
    const t = setInterval(() => set(advance), TICK_MS);
    return () => clearInterval(t);
  }, [s.playing]);

  const jumpToRun = () => setTimeout(() => runRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  const start = (d: DateId) => {
    set((p) => {
      let q: State = { ...p, view: d, playing: true, focus: LANES.find((x) => x.date === d)!.id as LaneId };
      for (const l of LANES.filter((x) => x.date === d)) q = { ...q, lanes: { ...q.lanes, [l.id]: withPos(q, l.id, 1) } };
      return q;
    });
    jumpToRun();
  };
  const dateStarted = (d: DateId) => LANES.filter((l) => l.date === d).every((l) => s.lanes[l.id].started);
  const view = DATES.find((d) => d.id === s.view)!;
  const now = DATES.find((d) => d.id === today(s))!;
  const anyMoving = LANES.some((l) => s.lanes[l.id].started && !atEnd(s, l.id) && !blocked(s, l.id));
  const ret = returnRow(s);

  return (
    <div className="page">
      <header className="top">
        <span className="brand">Document run</span>
        <span className="by">
          A demo by Abdallah Safi &middot; <a href={REPO}>source on GitHub</a>
        </span>
      </header>

      <section className="intro" aria-labelledby="intro-h">
        <h1 id="intro-h">An agent that fetches the filing checklist, and stops when it should</h1>
        <div className="intro-cols">
          <div className="intro-text">
            <p>
              Nino's filing track already knows which forms a household needs and where each one comes from. Getting them is still the
              household's job: sign in to payroll, the brokerage, the lender, the exchange, download, upload. The brokerage forms come
              last, and sometimes they come twice.
            </p>
            <p>
              So I built the step after the checklist: an agent that goes and gets each form in a real browser, hands the browser to you
              when a site wants a sign-in code, waits instead of guessing when a form isn't posted yet, and checks every file before it
              asks you to approve it.
            </p>
            <button className="btn primary big" onClick={() => start('jan')} disabled={dateStarted('jan')}>
              {dateStarted('jan') ? 'Running, see below' : 'Run the checklist'}
            </button>
            <p className="fine">A recorded run of a real browser on four mock sites. Every name and number is made up. No tax advice.</p>
          </div>
          <dl className="truth">
            <div>
              <dt>Recorded</dt>
              <dd>
                A real Chromium run against four mock sites. Claude picked every click from the page, one step at a time. You are
                watching that recording: {Object.values(RUNS).flat().length} runs, every one kept, with screenshots and timings.
              </dd>
            </div>
            <div>
              <dt>Real, live</dt>
              <dd>The verifier. It is the same code the run used, and it runs in your browser in "Try to break it".</dd>
            </div>
            <div>
              <dt>Mock</dt>
              <dd>
                The household, its employer, the four sites and every form and number. The sites are live:{' '}
                {['payroll', 'brokerage', 'lender', 'exchange'].map((x, i) => (
                  <span key={x}>{i ? ', ' : ''}<a href={`/sites/${x}`}>{x}</a></span>
                ))}
                .
              </dd>
            </div>
            <div>
              <dt>Not claimed</dt>
              <dd>No real sites or accounts, no tax advice, no filing. Not how Nino is built. Nino didn't ask for this and isn't involved.</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="panel" aria-labelledby="cl-h">
        <div className="panel-head">
          <div>
            <p className="eyebrow">1 &middot; Household view</p>
            <h2 id="cl-h">{HOUSEHOLD.household}, 2026 filing track</h2>
          </div>
          <nav className="dates" aria-label="Which run to show">
            {DATES.map((d) => {
              const open = dateUnlocked(s, d.id);
              return (
                <button key={d.id} className={`date ${s.view === d.id ? 'is-on' : ''}`} disabled={!open} aria-pressed={s.view === d.id}
                  title={open ? `Show the ${d.label} run` : d.id === 'feb' ? 'Finish the Jan 20 run first' : 'Unlocks once the return is prepared'}
                  onClick={() => set((p) => ({ ...p, view: d.id }))}>
                  <b>{d.label}, 2027</b>
                  <span>{d.what}</span>
                </button>
              );
            })}
          </nav>
        </div>
        <p className="hint" role="status">{nextHint(s)}</p>

        <ul className="rows">
          <li className="row">
            <span className="row-name">2025 federal return</span>
            <Chip kind="household">Household</Chip>
            <Chip kind="done">Done</Chip>
            <span className="row-note">In the Vault since last year.</span>
          </li>
          {DOCS.map((d) => {
            const v = docRow(s, d.docId);
            return (
              <li key={d.docId} className="row">
                <span className="row-name">{d.row}</span>
                <Chip kind={OWNER_KIND[v.owner]}>{v.owner}</Chip>
                <Chip kind={STATUS_KIND[v.status]}>{v.status}</Chip>
                <span className="row-note">{v.note} <span className="muted">From {d.siteName} (mock).</span></span>
              </li>
            );
          })}
          <li className="row">
            <span className="row-name">CoinTracker tax report</span>
            <Chip kind="household">Household</Chip>
            <Chip kind="done">Done</Chip>
            <span className="row-note">Synced. Figures are mock.</span>
          </li>
          <li className="row">
            <span className="row-name">Your return</span>
            <Chip kind="cpaOwner">CPA</Chip>
            <Chip kind={STATUS_KIND[ret.status]}>{ret.status}</Chip>
            <span className="row-note">{ret.note}</span>
          </li>
        </ul>
        <p className="fine">
          Row names are quoted from Nino's public filing page, plus the exchange's 1099-DA. Owners and statuses follow the pattern in Nino's
          public changelog (task owners in v1.54). Today in the simulation: {now.label}, 2027. The buttons above pick which run to show; they
          don't move the clock back.
        </p>
      </section>

      <section className="panel" ref={runRef} aria-labelledby="run-h">
        <div className="panel-head">
          <div>
            <p className="eyebrow">2 &middot; The run, {view.label}</p>
            <h2 id="run-h">{s.view === 'jan' ? 'Four sites, one agent' : s.view === 'feb' ? 'The retry the agent scheduled' : 'Checking again a month later'}</h2>
          </div>
          <div className="run-ctl">
            {s.view !== 'jan' && !dateStarted(s.view) && (
              <button className="btn primary" onClick={() => start(s.view)}>Run on {view.label}</button>
            )}
            {dateStarted(s.view) && (s.playing ? (
              <button className="btn" onClick={() => set((p) => ({ ...p, playing: false }))}>Pause</button>
            ) : anyMoving ? (
              <button className="btn" onClick={() => set((p) => ({ ...p, playing: true }))}>Resume</button>
            ) : null)}
          </div>
        </div>
        <Replay s={s} set={set} />
      </section>

      <section className="panel" aria-labelledby="rev-h">
        <p className="eyebrow">3 &middot; Review</p>
        <h2 id="rev-h">Nothing goes into the Vault without a yes</h2>
        <Review s={s} set={set} />
      </section>

      <section className="panel" aria-labelledby="cpa-h">
        <p className="eyebrow">4 &middot; CPA view</p>
        <h2 id="cpa-h">The same household, from the CPA's side</h2>
        <Cpa s={s} set={set} />
      </section>

      <section className="panel" aria-labelledby="brk-h">
        <p className="eyebrow">5 &middot; Try to break it</p>
        <h2 id="brk-h">Hand the verifier a bad file</h2>
        <BreakIt />
      </section>

      <section className="panel" aria-labelledby="runs-h">
        <p className="eyebrow">6 &middot; Every recorded run</p>
        <h2 id="runs-h">What happened, run by run</h2>
        <Runs s={s} set={set} jump={jumpToRun} />
      </section>

      <section className="panel how" aria-labelledby="how-h">
        <p className="eyebrow">7 &middot; How it works</p>
        <h2 id="how-h">How it works, and what it doesn't claim</h2>
        <div className="how-cols">
          <div>
            <h3>How it works</h3>
            <ol>
              <li>A TypeScript Playwright harness opens one mock site in Chromium.</li>
              <li>Each step, Claude gets the goal, the date and the page's accessibility snapshot, and returns one JSON action: click, type, download, wait, hand over, done, or give up.</li>
              <li>The harness refuses to type into a password or code field (that becomes a hand-over), blocks links off the site, and refuses "done" until a download has passed the verifier. Max 12 steps.</li>
              <li>Every download goes through the verifier: form type, tax year, issuer, name, account, the CORRECTED mark against the Vault copy, and a second source where one exists (1098 interest vs synced mortgage payments, 1099-B proceeds vs synced sells).</li>
              <li>Screenshots, actions, timings and verdicts are saved as JSON. This page replays them. No model runs here and there are no keys on the server.</li>
            </ol>
          </div>
          <div>
            <h3>What it doesn't claim</h3>
            <ul>
              <li>It has never touched a real payroll, brokerage, lender or exchange. Real sites add captchas, sessions that expire and layouts that change. That is the next thing to test, not something this shows.</li>
              <li>The forms are text PDFs I generated. No OCR: a scanned or photographed form is rejected.</li>
              <li>No tax advice, no tax math, no filing. The CoinTracker figure is shown beside a blank box for the CPA, not used.</li>
              <li>The person's sign-in in the recording was typed by the harness and is labelled that way.</li>
              <li>Nothing here says how Nino or CoinTracker is built. Nino didn't ask for this.</li>
            </ul>
          </div>
        </div>
        <div className="how-cols">
          <div>
            <h3>If this were real: my plan, not a claim about how Nino works</h3>
            <ul>
              <li>
                <b>Where the browser lives.</b> A remote browser per household, run on the product's servers and streamed to their screen. They sign in
                there themselves; the agent drives the same session afterwards and never sees the password.
              </li>
              <li>
                <b>Next season.</b> Keep that site's session (cookies, remembered device) encrypted per household, so the Feb 16 retry starts
                signed in. When the site expires it, the run stops on the same "Your turn" card.
              </li>
              <li>
                <b>What breaks first.</b> Sign-in walls (device checks, captchas, sessions that expire in days), then page changes. Neither
                can land a wrong year, person or account: the verifier, not the agent, decides what reaches the approval card.
              </li>
            </ul>
          </div>
          <div>
            <h3>Changed after review (Dec 12, 2026)</h3>
            <ul>
              <li>
                The verifier got stricter: it now needs each form's amounts, matches whole names, only accepts the printed CORRECTED mark,
                and explains each blank basis from that sale's own fields. All 35 runs were recorded again with it. The tallies came out
                the same.
              </li>
              <li>The return now waits on the CPA settling the 1099-DA basis, not only on four approvals.</li>
              <li>
                The CPA request was redrafted twice with a tighter prompt: the first draft offered a "just reply yes" shortcut, which is not
                how basis gets supported, and the second said "a plain yes is not enough" because my prompt mentioned it.
              </li>
              <li>Replays and the date buttons no longer change what is in the Vault; playback can be paused.</li>
            </ul>
          </div>
        </div>
        <h3>Sources</h3>
        <ul className="sources">
          {[...sources.nino, ...sources.irs].map((x) => (
            <li key={x.what}>
              {x.what.replace(/\.$/, '')}. <a href={x.url}>{x.url.replace('https://', '')}</a>
            </li>
          ))}
          <li>Retrieved {sources.retrieved}. The 1099-B posting date on the mock brokerage is made up; the page itself says "mid-February".</li>
        </ul>
      </section>

      <footer className="foot">
        Built by Abdallah Safi &middot; <a href={REPO}>github.com/PohTeyToe/cointracker-demo</a> &middot; Not affiliated with Nino or
        CoinTracker. Every name, site and number in the household is made up.
      </footer>
    </div>
  );
}
