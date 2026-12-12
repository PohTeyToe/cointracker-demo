# Review log

## Round 1 (2026-12-12)

Two reviewers read the first build: one read the code, one used the page. Every finding was fixed. None were dismissed.

Regression tests live in `src/verifier/review-round1.test.ts` (verifier) and `src/app/model.test.ts` (page state). Against the old verifier, 7 of the 11 verifier tests failed. The two C6 tests went through the new shared PDF reader, so they could not fail on the old code. The page-state tests target the rewritten model, whose old version had no way to separate facts from playback. `npm test` now runs 31 tests, up from 14.

### Code

| Finding | Fix | Test |
|-|-|-|
| C1. A W-2 or 1099-DA with headers and no amounts passed ("Reported on all 0 sales"). | Each form type now has required boxes (W-2 1 and 2, 1098 box 1, 1099-B 1d and 1e, 1099-DA 1f). A 1099-DA also needs its sales, and they must add up to box 1f. A new "Amounts" check fails otherwise. | C1: three tests (headers-only W-2, headers-only 1099-DA, sales that don't add up) |
| C2. Four approvals marked the return Prepared while the exchange still needed the CPA and the request was a draft. | The return is Prepared only when all four forms are in the Vault and the CPA has settled the 1099-DA basis. The CPA panel has a simulated "Records received: mark basis settled" step after the request is sent. Mar 3 unlocks only after that. | C2: two tests; `npm run check` also fails if Mar 3 opens early |
| C3. Recipient matching took substrings, so "Maren Ellery-Smith" passed. | Names are split on "and", "&" and commas. Each one must equal a household member's whole normalized name. Hyphens are kept. | C3: three tests (near-name rejected, exact accepted, joint 1098 needs every name) |
| C4. Any "CORRECTED" text counted as the mark. | Only a run of text that is exactly "CORRECTED" counts. Any other "corrected" text marks the result as unclear, and the mark check fails. | C4: two tests |
| C5. Replaying flipped Stale back to Prepared, and approvals carried into other recordings. | State is split into facts and playback. A lane's result, the recording it came from, the cards, the request and the basis are set the first time a run finishes and never change after that. Replays, the date buttons and recording picks only change what is on screen. | C5/O1/O4: three tests; `npm run check` checks Stale holds after viewing Jan 20 |
| C6. Uploaded PDFs stopped at page 5 while the harness read every page. | One shared reader (`src/verifier/pdfText.ts`) used by both. It reads every page up to 50 and rejects longer files with a plain message. | C6: form on page 7 found; 51-page file rejected |
| C7. Every blank basis was described as "bought before 2026, box 9 noncovered". | The reason comes from each row: noncovered and bought before 2026, covered with no basis, or noncovered but bought in 2026 (inconsistent). The gaps table has a "Why blank" column. | C7: a covered 2026 sale is not called "bought before 2026" |
| C8 and O1. Back and manual stepping were overridden by the 1.3 s timer, so the card vanished and the row flipped to "Fetching". | Playback has Pause and Resume. Back, Next and Skip pause it. Rows read from facts, so a finished lane stays finished. | C8: advance does nothing while paused; `npm run check` presses Back and checks the step holds for 3 s |

### Page and copy

| Finding | Fix |
|-|-|
| O2. The CPA request offered "just reply yes". | Redrafted with `npm run draft` and a tighter prompt asking for purchase records and confirmation of the report lots. The first redraft said "a plain yes is not enough", which came from my prompt naming the shortcut. I reworded the prompt and drafted once more. Not hand-edited. Disclosed on the page and in the README. |
| O3. No view of how this would work for real. | "If this were real" section: a remote browser per household, session reuse next season, and what breaks first. Labelled as my plan, not a claim about Nino. |
| O4. After Mar 3 the date strip said "Simulated date: Jan 20" while rows showed later facts. | The date buttons choose which run to show. The footer gives today in the simulation as the latest date run. |
| O5. New pending cards rendered below approved ones. | Pending cards sort first. Decided cards fold to one line with "Show details". |
| O6. Runs tables cut off at 390px. | Each run table sits in a fold, and the "Rejected files" column hides below 560px. No horizontal overflow at 390px. |
| O7. Replay screenshots couldn't be opened at 390px. | Each screenshot links to the full-size image ("tap to enlarge"). The approval card screenshot does too. |
| O8. Copy. | "Declined: Wrong year." now has its period. The 1099-DA row shows one status, not "Done" beside "Needs CPA". The CPA row reads "Waiting" once the request is sent. The "Your turn" card says a password on this screen, then a one-time code, which is what the mock payroll site asks for. |

### Re-recorded after the fixes

All 35 runs were recorded again on 2026-12-12 with the fixed verifier. Tallies did not change: payroll handed over 5 of 5, brokerage Jan 20 waiting 5 of 5, lender 2026 form first 5 of 5, lender harder page rejected first then passed 5 of 5, exchange 5 of 5, Feb 16 5 of 5, Mar 3 5 of 5. Timings and screenshots are new. Nothing was tuned to change a result.

### Checked

`npm test` 31 of 31. `npm run build` clean. `npm run check` passes at 1360px and 390px against the production preview. A manual click-through of the changed paths at both widths showed no console errors and no horizontal overflow.

## Round 2 (2026-12-12)

The reviewer said ship, with three copy fixes.

- The "Someone else's W-2" sample read "made out to is Avery Lindqvist is not a member of this household". The cause was general: every reject headline was built as "<check> is <detail>", which also broke for the account check ("account is ends 9999") and missing amounts. Each failed check now supplies its own sentence. The tax-year sentence is unchanged, and it is the only reject headline stored in the recordings, so nothing had to be re-recorded. Test: `src/verifier/headline.test.ts` (4 of its 5 tests failed before the fix).
- "run on our side" now reads "run on the product's servers".
- "Neither can make a wrong file land" now reads "Neither can land a wrong year, person or account".
