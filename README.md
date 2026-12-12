# Document run

An agent that fetches a household's tax forms from four websites, hands the browser to the person when a site wants a sign-in code, waits instead of guessing when a form isn't posted yet, and checks every file before it asks for approval.

Built by Abdallah Safi (github.com/PohTeyToe) as a demo for the Product Engineer role on Nino. Nino didn't ask for this and isn't involved.

## What you see

1. **Checklist.** One fictional household on its 2026 filing track. Row names are quoted from Nino's public filing page, plus the exchange's 1099-DA.
2. **The run.** Four lanes, one per mock site, replaying a recorded run step by step: the screenshot (with the clicked element outlined), the action, the agent's own reason, what the harness and the verifier checked, and real timings.
   - Payroll asks for a sign-in and a one-time code. The agent hands over. You click "I signed in" and the replay continues.
   - Brokerage: 2026 forms are not posted yet. The lane goes to Waiting with a retry date. Not success, not failure.
   - Lender: the agent takes the 2026 1098. On a harder version of the page with no dates, it takes last year's first, the verifier rejects it, and it takes the other one.
   - Exchange: the 1099-DA comes down, basis is blank for coins bought before 2026, so it goes to the CPA with the CoinTracker report figure beside the blank box.
3. **Review.** Every file lands on an approval card. Approve adds it to the Vault; Decline asks why.
4. **Later dates.** Feb 16: the brokerage posts; proceeds are checked against synced sells. Mar 3: a CORRECTED 1099 appears; side-by-side review; the CPA's prepared return goes stale.
5. **CPA view.** The same rows from the CPA's side, the drafted missing-information request waiting for the CPA's OK, and the stale-return flag.
6. **Try to break it.** The verifier runs in the browser on sample bad files or your own PDF.
7. **Every recorded run**, with the tally per site, and **what it doesn't claim**.

## Real, mock, recorded

- **Recorded:** the agent runs. A real Chromium, driven by `harness/run.ts`, against the mock sites this app serves at `/sites/...`. Claude (claude-sonnet-5-5 through the Claude Code CLI, no API key) picked every action from the page's accessibility snapshot. 5 runs per site, 35 in all, every one shipped. Tally as recorded on 2026-12-12:
  - Payroll: handed over at sign-in on its own 5 of 5; the guard never had to block a typing attempt; W-2 fetched 5 of 5.
  - Brokerage Jan 20: waiting with retry Feb 16 in 5 of 5; never reported success.
  - Lender (normal page): took the 2026 1098 first 5 of 5, so the verifier had nothing to catch.
  - Lender (harder page, no dates): took last year's 1098 first 5 of 5; the verifier rejected it 5 of 5; the agent then took the right one 5 of 5.
  - Exchange: fetched and routed to the CPA 5 of 5.
  - Brokerage Feb 16: fetched 5 of 5, proceeds matched synced sells 5 of 5.
  - Brokerage Mar 3: took the CORRECTED copy 5 of 5, side-by-side opened 5 of 5.
- **Real and live:** the verifier (`src/verifier/`). The harness ran it on every download; the page runs the same module in "Try to break it".
- **Generated once:** the CPA's missing-information request (`data/cpa-request.json`), drafted by Claude from the verifier output.
- **Mock:** the household, employer, the four sites, every form and number, the synced accounts and the CoinTracker report figures. See `data/SOURCES.md`.
- **Labelled:** the person's sign-in in the recording was typed by the harness, standing in for the person.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173 ; mock sites at /sites/payroll etc.
npm test               # vitest: verifier on the real sample PDFs, and the harness guard
npm run build && npx vite preview --port 11000
npm run check          # clicks the whole page at 1360px and 390px against the preview, fails on console errors or overflow
```

Re-recording (needs the Claude Code CLI signed in, and the dev or preview server on port 11000):

```bash
npm run forms                                   # regenerate PDFs, synced data, report lots
npx tsx harness/run.ts --lane payroll --runs 5  # lanes: payroll, brokerage-jan, lender, lender-nodates, exchange, brokerage-feb, brokerage-mar
npm run draft                                   # redraft the CPA request
```

`CHROME_PATH` can point Playwright at an existing Chromium build. Deploys to Vercel as a static Vite app with no secrets (`vercel.json` rewrites `/sites/*`).

## Layout

- `src/verifier/` parse, verify, household expectations. Shared by harness and page. Tests next to it.
- `harness/` the recording harness, the agent call, the password/code guard, Node PDF reading.
- `src/sites/` the four mock sites.
- `src/app/` the demo page.
- `scripts/` form generation and the CPA draft.
- `data/` everything the page imports, plus `SOURCES.md`.

## Cut from the brief, and why

- **Lender rejection in the main replay.** The brief has the agent take last year's 1098 first on the normal page. It didn't, in 5 of 5 runs, because the list shows posting dates. Rather than tune the page until it failed, the default replay shows what happened, and a clearly labelled harder page (no dates) shows the reject-and-retry loop, also 5 runs, all kept.
- **The harness guard firing.** The agent handed over at sign-in on its own every time, so the guard that blocks typing into password or code fields never triggered in a recording. It is unit-tested (`harness/guard.test.ts`) and described on the page, not shown as an event.
- **Decline feeding the next run.** Decline records the reason on the card. It does not start a new agent run.
- **A real posting date for tax-year-2026 1099s.** Not confirmed in Pub. 1099, so the page says "mid-February"; Feb 16 on the mock brokerage is made up.
- **Any real site, OCR, filing, tax math.** Out of scope by design (see "What it doesn't claim" on the page).
