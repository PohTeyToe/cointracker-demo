// The AI step for the CPA panel: Claude drafts the missing-information request from the
// verifier's 1099-DA findings. Run once beforehand; the page shows the saved draft.
//   npx tsx scripts/draft-request.ts
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFormFile } from '../harness/pdf';
import { contextFor, expectationFor } from '../src/verifier/household';
import { verify } from '../src/verifier/verify';

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2 });
const root = join(import.meta.dirname, '..');
const { form } = await readFormFile(join(root, 'public', 'files', '1099da-2026.pdf'));
const v = verify(form, expectationFor('1099da'), contextFor('1099da'));
const facts = v.basisGaps.map((g) => ({
  asset: g.asset,
  units: g.units,
  acquired: g.acquired,
  proceeds: usd(g.proceeds),
  coinTrackerReportBasis: g.report ? usd(g.report.basis) : null,
}));

const prompt = `Draft a short message from a household's CPA team to the household (Jo Ellery). It goes out only after the CPA approves it.

Facts (all fictional, for a demo):
- Jo's 2026 Form 1099-DA from Brindlecoin leaves cost basis blank on these sales, because the coins were bought before 2026 (box 9, noncovered):
${JSON.stringify(facts, null, 2)}
- The household's CoinTracker report has a basis figure for each lot (coinTrackerReportBasis).

Ask Jo for one thing: records that show what was paid for those coins and when (exchange purchase history or statements), or a yes that the CoinTracker figures came from complete wallet and exchange history. Say why in one sentence. List the two sales.

Rules: plain, warm, short (under 110 words). No tax advice, no estimate of tax owed, no numbers other than the ones above. No em dashes. No greeting fluff. Sign off as "Your CPA team". Output only the message text.`;

const out = execFileSync(
  'claude',
  ['-p', '--model', 'sonnet', '--tools', '', '--setting-sources', '', '--no-session-persistence', '--output-format', 'json'],
  { input: prompt, encoding: 'utf-8' },
);
const j = JSON.parse(out);
const text: string = j.result.trim();
if (/[—–]/.test(text)) throw new Error('draft has a dash character; rerun');
writeFileSync(
  join(root, 'data', 'cpa-request.json'),
  JSON.stringify(
    {
      generated: true,
      by: Object.keys(j.modelUsage ?? {})[0] ?? 'sonnet',
      via: 'Claude Code CLI, run once on ' + new Date().toISOString().slice(0, 10),
      input: facts,
      prompt,
      text,
    },
    null,
    2,
  ) + '\n',
);
console.log(text);
