# Document run

An agent that fetches a household's tax forms from four websites, hands the browser to the person when a site wants a sign-in code, waits instead of guessing when a form isn't posted yet, and checks every file before it asks for approval.

Built by Abdallah Safi as a demo for the Product Engineer role on Nino. Nino didn't ask for this and isn't involved.

Live: https://checklist-run.vercel.app. Source: https://github.com/PohTeyToe/cointracker-demo.

## What you see

1. **First screen: the run, playing.** A browser frame replays the recorded run on load, one site at a time, beside a checklist laid out like the card on Nino's public filing page (row names quoted from it, plus the exchange's 1099-DA). Rows move from To fetch to Agent fetching, Your turn, Not posted, Checked, and In Vault. Pause, Back and Next sit under the frame; with reduced motion on, nothing plays until you press Play.
   - Payroll asks for a sign-in and a one-time code. The agent hands over and the row says "Your turn". Press "I signed in", or wait and the harness signs in, as it did in the recording.
   - Brokerage: 2026 forms are not posted yet. The lane goes to Waiting with a retry date. Not success, not failure.
   - Lender: the agent takes the 2026 1098. Flip "Dates hidden" to replay a harder version of the page with no dates: it takes last year's first, the verifier rejects it, and it takes the other one.
   - Exchange: the 1099-DA comes down with basis blank on two sales, so it goes to the CPA with the CoinTracker report figure beside each blank box and the reason each one is blank.
   - "Show the agent's reasoning" opens the step detail: the agent's own reason, what the harness and the verifier checked, real timings, and a picker for all five recordings.
2. **Review.** Every file lands on an approval card, newest pending first; decided cards fold up. Approve adds it to the Vault; Decline asks why.
3. **Check a PDF.** "Check a sample PDF yourself" on the first screen runs the verifier on last year's 1098 in one click. More samples, or drop in your own PDF; it is read in the tab and never uploaded.
4. **Later dates.** Feb 16: the brokerage posts; proceeds are checked against synced sells. The return is Prepared only once all four forms are approved and the CPA has settled the 1099-DA basis. Mar 3 then opens: a CORRECTED 1099 appears, side-by-side review, and the prepared return goes stale. The date buttons only choose which run to show. What is in the Vault comes from what you approved, not from what you are watching.
5. **CPA view.** The same rows from the CPA's side, the drafted missing-information request waiting for the CPA's OK, a simulated "records received" step that settles the basis, and the stale-return flag.
6. **What I decided**, **every recorded run** with the tally per site, and **how it works / what it doesn't claim / if this were real**.

## Real, mock, recorded

- **Recorded:** the agent runs. A real Chromium, driven by `harness/run.ts`, against the mock sites this app serves at `/sites/...`. Claude (claude-sonnet-5-5 through the Claude Code CLI, no API key) picked every action from the page's accessibility snapshot. 5 runs per site, 35 in all, every one shipped. Tally as recorded on 2026-12-12 (all 35 re-recorded the same day after review, with the stricter verifier; the tallies did not move):
  - Payroll: handed over at sign-in on its own 5 of 5; the guard never had to block a typing attempt; W-2 fetched 5 of 5.
  - Brokerage Jan 20: waiting with retry Feb 16 in 5 of 5; never reported success.
  - Lender (normal page): took the 2026 1098 first 5 of 5, so the verifier had nothing to catch.
  - Lender (harder page, no dates): took last year's 1098 first 5 of 5; the verifier rejected it 5 of 5; the agent then took the right one 5 of 5.
  - Exchange: fetched and routed to the CPA 5 of 5.
  - Brokerage Feb 16: fetched 5 of 5, proceeds matched synced sells 5 of 5.
  - Brokerage Mar 3: took the CORRECTED copy 5 of 5, side-by-side opened 5 of 5.
- **Real and live:** the verifier (`src/verifier/`). The harness ran it on every download; the page runs the same module in "Try to break it".
- **Generated, not live:** the CPA's missing-information request (`data/cpa-request.json`), drafted by Claude from the verifier output. Drafted three times in all; see below.
- **Mock:** the household, employer, the four sites, every form and number, the synced accounts and the CoinTracker report figures. See `data/SOURCES.md`.
- **Labelled:** the person's sign-in in the recording was typed by the harness, standing in for the person.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173 ; mock sites at /sites/payroll etc.
npm test               # vitest, 44 tests: verifier on the real sample PDFs, review regressions, page state model, harness guard
npm run build && npx vite preview --port 11000
CHROME_PATH=... npm run check   # clicks the whole page at 1440px and 390px (and checks reduced motion) against the preview, fails on console errors or overflow
```

Re-recording (needs the Claude Code CLI signed in, and the dev or preview server on port 11000):

```bash
npm run forms                                   # regenerate PDFs, synced data, report lots
npx tsx harness/run.ts --lane payroll --runs 5  # lanes: payroll, brokerage-jan, lender, lender-nodates, exchange, brokerage-feb, brokerage-mar
npm run draft                                   # redraft the CPA request
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm test` and `npm run build` on every push. The page click-through (`npm run check`) needs a browser and a running preview, so it runs locally, not in CI.

`CHROME_PATH` can point Playwright at an existing Chromium build. Deploys to Vercel as a static Vite app with no secrets (`vercel.json` rewrites `/sites/*`). The page loads the Figtree font from Google Fonts.

## Layout

- `src/verifier/` parse, verify, household expectations. Shared by harness and page. Tests next to it.
- `harness/` the recording harness, the agent call, the password/code guard, Node PDF reading.
- `src/sites/` the four mock sites.
- `src/app/` the demo page.
- `scripts/` form generation and the CPA draft.
- `data/` everything the page imports, plus `SOURCES.md`.

## Changed 2026-12-13: the first screen

The page used to open on paragraphs and a real/mock box. It now opens on the run itself, playing beside the checklist, with the PDF check one click away. The playback, verifier, tallies and recordings are unchanged; the Jan 20 lanes now play one after another instead of side by side, so the checklist fills one row at a time, and only the lane on screen moves.

A code review of the rebuild found that a PDF holding two different W-2s passed with the first person's name and the second person's amounts. The verifier now rejects a file whose name, issuer, account, year, form type or any box differs between its parts ("One form"). Test: `src/verifier/review-1213.test.ts`.

## Cut from the brief, and why

- **Lender rejection in the main replay.** The brief has the agent take last year's 1098 first on the normal page. It didn't, in 5 of 5 runs, because the list shows posting dates. Rather than tune the page until it failed, the default replay shows what happened, and a clearly labelled harder page (no dates) shows the reject-and-retry loop, also 5 runs, all kept.
- **The harness guard firing.** The agent handed over at sign-in on its own every time, so the guard that blocks typing into password or code fields never triggered in a recording. It is unit-tested (`harness/guard.test.ts`) and described on the page, not shown as an event.
- **Decline feeding the next run.** Decline records the reason on the card. It does not start a new agent run.
- **Waiting days for the household's records.** The CPA's "records received" button stands in for that wait.
- **A real posting date for tax-year-2026 1099s.** Not confirmed in Pub. 1099, so the page says "mid-February"; Feb 16 on the mock brokerage is made up.
- **Any real site, OCR, filing, tax math.** Out of scope by design (see "What it doesn't claim" on the page).

## Changes after the first build (2026-12-12)

- The verifier now needs each form's amounts (an empty W-2 or 1099-DA used to pass), matches whole recipient names, only takes the printed CORRECTED mark, reads every PDF page up to 50, and gives each blank basis its own reason. All 35 runs were recorded again with it. Tallies are unchanged; timings and screenshots are new.
- The CPA request was drafted three times with `npm run draft`, never hand-edited. The first draft offered a "just reply yes" shortcut. My tightened prompt then produced "a plain yes is not enough", so I reworded the prompt and drafted once more.
