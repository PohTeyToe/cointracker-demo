import { useEffect, useState } from 'react';
import './app.css';
import { advance, allInVault, basisOpen, blocked, cardOf, done, initialState, LANES, laneById, runOf, RUNS, startDate, type State } from './model';
import sources from '../../data/public-sources.json';
import { delayOf, Stage } from './Stage';
import { Checklist } from './Checklist';
import { Review } from './Review';
import { Cpa } from './Cpa';
import { BreakIt } from './BreakIt';
import { Runs } from './Runs';
import { smooth } from './ui';

export const REPO = 'https://github.com/PohTeyToe/cointracker-demo';

function nextHint(s: State): string {
  const jan = LANES.filter((l) => l.date === 'jan');
  if (!jan.some((l) => s.lanes[l.id].started)) return 'Press Play to watch the agent work through four sites.';
  if (jan.some((l) => blocked(s, l.id))) return 'Payroll wants a sign-in code, so the agent handed the browser to you.';
  if (!jan.every((l) => done(s, l.id))) return s.playing ? 'The agent is working through the sites, one at a time.' : 'Paused. Press Play, or step through by hand.';
  if (!s.lanes['brokerage-feb'].started)
    return jan.some((l) => cardOf(s, l.id) === 'pending')
      ? 'Approve the checked files below. The brokerage 1099 is not out yet: open Feb 16.'
      : 'Open Feb 16, the retry date the agent set for the brokerage.';
  if (!done(s, 'brokerage-feb')) return 'Feb 16: the retry the agent scheduled is running.';
  if (!allInVault(s)) {
    const declined = LANES.find((l) => typeof s.cards[l.id] === 'object');
    if (declined && !LANES.some((l) => cardOf(s, l.id) === 'pending'))
      return `You declined the ${laneById(declined.id).form}. A real run would fetch it again with your reason; here, press Undo on its card.`;
    return 'Approve the files waiting below. The return needs all four in the Vault.';
  }
  if (basisOpen(s))
    return s.request === 'sent'
      ? 'In the CPA view below, mark the basis settled (a simulated reply).'
      : 'One thing left: the blank 1099-DA basis. The CPA approves the drafted request below.';
  if (!s.lanes['brokerage-mar'].started) return 'The return is prepared. Open Mar 3.';
  if (!done(s, 'brokerage-mar')) return 'Mar 3: the agent checks the brokerage again.';
  if (cardOf(s, 'brokerage-mar') === 'pending') return 'A CORRECTED 1099 arrived. Compare it side by side below.';
  return 'That is the season. Check a PDF of your own, or replay any recorded run.';
}

const firstPick = (set: keyof typeof RUNS) => RUNS[set].map((r) => r.steps.find((st) => st.download)?.download?.verdict.outcome);
const lenderRight = firstPick('lender').filter((o) => o && o !== 'reject').length;
const lenderTotal = RUNS.lender.length;
const guardFired = RUNS.payroll.filter((r) => r.counts.guardBlocks > 0).length;
const handedOver = RUNS.payroll.filter((r) => r.counts.handoverByAgent > 0).length;

export default function App() {
  const [s, set] = useState<State>(initialState);
  const [checkRuns, setCheckRuns] = useState(0);

  // The run plays on load, unless the visitor asked for reduced motion: then it waits for Play.
  useEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) set((p) => startDate(p, 'jan'));
  }, []);
  // One step per tick; the delay follows the step on screen (see delayOf).
  const shown = runOf(s, s.focus).steps[s.lanes[s.focus].pos - 1];
  // Any state change restarts the wait. A held hand-over returns the same state, so it ticks no further
  // until it is handed back, which is itself a state change.
  useEffect(() => {
    if (!s.playing) return;
    const t = setTimeout(() => set(advance), delayOf(shown));
    return () => clearTimeout(t);
  }, [s, shown]);

  const checkSample = () => setCheckRuns((n) => n + 1);

  return (
    <div className="page">
      <header className="top">
        <span className="brand">Document run <span className="brand-for">for Nino</span></span>
        <nav className="top-nav" aria-label="Page">
          <a href="#check">Check a PDF</a>
          <a href="#how">How it works</a>
          <a href={REPO}>Code</a>
        </nav>
      </header>

      <section className="hero hero-grid" aria-labelledby="hero-h">
        <div className="hero-text">
          <h1 id="hero-h">Nino's checklist names each form's source. This agent fetches them.</h1>
          <p className="hero-sub">
            It stops when a person should decide.{' '}
            <button className="linkish strong" onClick={checkSample}>Check a sample PDF yourself</button>
          </p>
          <p className="hero-src">
            Source: <a href={sources.nino[1].url}>Nino changelog v1.51</a>, Oct 7 2026: the checklist "names where each form comes from".
          </p>
        </div>
        <Stage s={s} set={set} />
        <Checklist s={s} set={set} hint={nextHint(s)} />
      </section>

      <section className="panel" aria-labelledby="rev-h">
        <p className="eyebrow">Review</p>
        <h2 id="rev-h">Nothing goes into the Vault without a yes</h2>
        <Review s={s} set={set} />
      </section>

      <section className="panel" id="check" aria-labelledby="brk-h">
        <p className="eyebrow">Try it on your own file</p>
        <h2 id="brk-h">Check a tax PDF with the verifier the agent used</h2>
        <BreakIt trigger={checkRuns} />
      </section>

      <section className="panel" aria-labelledby="cpa-h">
        <p className="eyebrow">CPA view</p>
        <h2 id="cpa-h">The same household, from the CPA's side</h2>
        <Cpa s={s} set={set} />
      </section>

      <section className="panel" aria-labelledby="dec-h">
        <p className="eyebrow">What I decided</p>
        <h2 id="dec-h">Three calls I made while building it</h2>
        <ol className="decisions">
          <li>
            <b>I kept the lender result honest.</b> I planned for the agent to grab last year's 1098 so the verifier could catch it. It took the
            right one first in {lenderRight} of {lenderTotal} runs, because the page shows posting dates. Instead of tuning the page until it failed, I built a labelled harder
            page with no dates. Flip "Dates hidden" above to watch the reject and retry.
          </li>
          <li>
            <b>The agent never types a password or code.</b> It handed the browser over on its own in {handedOver} of {RUNS.payroll.length} payroll
            runs. The harness also refuses to type into those fields, as a backstop. That guard had to fire in {guardFired} of{' '}
            {RUNS.payroll.length} recordings; it is unit-tested.
          </li>
          <li>
            <b>Four approvals don't prepare the return.</b> The exchange leaves basis blank on some sales, so the return also waits on the CPA
            settling it. Approving files faster can't skip that.
          </li>
        </ol>
      </section>

      <section className="panel" aria-labelledby="runs-h">
        <p className="eyebrow">Every recorded run</p>
        <h2 id="runs-h">What happened, run by run</h2>
        <Runs s={s} set={set} jump={() => window.scrollTo({ top: 0, behavior: smooth() })} />
      </section>

      <section className="panel how" id="how" aria-labelledby="how-h">
        <p className="eyebrow">How it works</p>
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
            <h3>Sources</h3>
            <ul className="sources">
              {[...sources.nino, ...sources.irs].map((x) => (
                <li key={x.what}>
                  {x.what.replace(/\.$/, '')}. <a href={x.url}>{x.url.replace('https://', '')}</a>
                </li>
              ))}
              <li>Retrieved {sources.retrieved}. The 1099-B posting date on the mock brokerage is made up; the page itself says "mid-February".</li>
            </ul>
          </div>
        </div>
      </section>

      <footer className="foot">
        Built by Abdallah Safi &middot; <a href={REPO}>github.com/PohTeyToe/cointracker-demo</a> &middot; Not affiliated with Nino or
        CoinTracker. Every name, site and number in the household is made up.
      </footer>
    </div>
  );
}
