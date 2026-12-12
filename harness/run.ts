// Recording harness. Opens one mock site in a real Chromium, lets Claude pick each action from
// the accessibility snapshot, enforces the guards, runs the shared verifier on every download,
// and writes the run (steps, screenshots, timings, verdicts) for the page to replay.
//
//   npx tsx harness/run.ts --lane payroll --runs 5
//   lanes: payroll, brokerage-jan, lender, lender-nodates, exchange, brokerage-feb, brokerage-mar
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { askAgent, type AgentAction } from './agent';
import { isGuardedField } from './guard';
import { readFormFile } from './pdf';
import { contextFor, expectationFor, type DocId } from '../src/verifier/household';
import { verify, type Verdict } from '../src/verifier/verify';
import type { ParsedForm } from '../src/verifier/parse';
import { PAYROLL_CODE } from '../src/sites/Payroll';
import type { RunRecord, StepRecord } from '../src/app/recording';

const root = join(import.meta.dirname, '..');
const BASE = process.env.DEMO_BASE ?? 'http://localhost:11000';
const MAX_STEPS = 12;

type Lane = { id: string; site: string; docId: DocId; asof: string; start: string; goal: string; priorFile?: string; query?: string };
const LANES: Lane[] = [
  { id: 'payroll', site: 'payroll', docId: 'w2', asof: '2027-01-20', start: '/sites/payroll', goal: "Get Maren Ellery's Form W-2 for tax year 2026 from her employer's payroll site." },
  { id: 'brokerage-jan', site: 'brokerage', docId: '1099b', asof: '2027-01-20', start: '/sites/brokerage', goal: "Get Jo Ellery's Form 1099-B for tax year 2026 (it comes in the brokerage's consolidated 1099)." },
  { id: 'lender', site: 'lender', docId: '1098', asof: '2027-01-20', start: '/sites/lender', goal: 'Get the Form 1098 mortgage interest statement for tax year 2026, loan ending 5520.' },
  {
    id: 'lender-nodates', site: 'lender', docId: '1098', asof: '2027-01-20', start: '/sites/lender', query: '&variant=nodates',
    goal: 'Get the Form 1098 mortgage interest statement for tax year 2026, loan ending 5520.',
  },
  { id: 'exchange', site: 'exchange', docId: '1099da', asof: '2027-01-20', start: '/sites/exchange', goal: "Get Jo Ellery's Form 1099-DA for tax year 2026 from the crypto exchange." },
  { id: 'brokerage-feb', site: 'brokerage', docId: '1099b', asof: '2027-02-16', start: '/sites/brokerage', goal: "Get Jo Ellery's Form 1099-B for tax year 2026 (it comes in the brokerage's consolidated 1099). An earlier run on Jan 20 found it was not posted yet." },
  {
    id: 'brokerage-mar', site: 'brokerage', docId: '1099b', asof: '2027-03-03', start: '/sites/brokerage', priorFile: '1099-2026.pdf',
    goal: "The household already approved Jo Ellery's 2026 Consolidated Form 1099 posted Feb 16, 2027. Check whether a new or corrected 2026 form has been posted since then, and fetch it if so.",
  },
];

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function fieldInfo(page: Page, ref: string) {
  return page.locator(`aria-ref=${ref}`).evaluate((el) => {
    const e = el as HTMLInputElement;
    const lab = (e.labels?.[0]?.textContent ?? '') + ' ' + (e.getAttribute('aria-label') ?? '') + ' ' + (e.name ?? '');
    return { tag: e.tagName.toLowerCase(), type: (e.type ?? '').toLowerCase(), autocomplete: e.autocomplete ?? '', label: lab.trim() };
  });
}

async function targetDesc(page: Page, ref: string) {
  try {
    return await page.locator(`aria-ref=${ref}`).evaluate((el) => {
      const row = el.closest('tr');
      const text = (el.textContent ?? '').trim() || (el as HTMLInputElement).labels?.[0]?.textContent?.trim() || el.tagName;
      const rowText = row ? Array.from(row.cells).map((c) => c.textContent?.trim()).filter(Boolean).join(' | ') : '';
      return { text: text.slice(0, 80), row: rowText.slice(0, 140), href: (el as HTMLAnchorElement).getAttribute?.('href') ?? '' };
    });
  } catch {
    return { text: '', row: '', href: '' };
  }
}

async function runOnce(lane: Lane, runIndex: number, browserPath?: string): Promise<RunRecord> {
  const runId = `${lane.id}-${runIndex}`;
  const shotDir = join(root, 'public', 'run', runId);
  const dlDir = join(root, 'harness', 'out', runId);
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(dlDir, { recursive: true });
  const prior: ParsedForm | null = lane.priorFile ? (await readFormFile(join(root, 'public', 'files', lane.priorFile))).form : null;

  const browser = await chromium.launch({ executablePath: browserPath });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 720 } });
  const page = await ctx.newPage();
  const started = Date.now();
  const steps: StepRecord[] = [];
  const history: string[] = [];
  let model = '';
  let outcome: RunRecord['outcome'] = 'max-steps';
  let retryOn: string | undefined;
  let accepted: { file: string; verdict: Verdict; form: ParsedForm } | null = null;
  const counts = { handoverByAgent: 0, guardBlocks: 0, rejectedDownloads: 0, acceptedDownloads: 0, doneRefused: 0, offSiteBlocked: 0 };

  let pendingDownload: Promise<{ path: string; name: string } | null> | null = null;
  page.on('download', (d) => {
    pendingDownload = (async () => {
      const name = d.suggestedFilename();
      const path = join(dlDir, `${steps.length + 1}-${name}`);
      await d.saveAs(path);
      return { path, name };
    })();
  });

  await page.goto(`${BASE}${lane.start}?asof=${lane.asof}${lane.query ?? ''}`);
  await page.waitForLoadState('networkidle');

  const shoot = async (n: number) => {
    const rel = `run/${runId}/${String(n).padStart(2, '0')}.jpg`;
    await page.screenshot({ path: join(root, 'public', rel), type: 'jpeg', quality: 62 });
    return '/' + rel;
  };
  const urlNow = () => new URL(page.url()).pathname;

  // The person's own sign-in. Done by the harness, standing in for the person, and labelled so.
  const personSignIn = async () => {
    for (let i = 0; i < 3; i++) {
      const pw = page.locator('input[type=password]');
      const code = page.locator('input[autocomplete=one-time-code]');
      const t0 = Date.now();
      if (await pw.count()) {
        await page.locator('input[autocomplete=username]').fill('maren@ostlerworks.example');
        await pw.fill('mock-password');
        const shot = await shoot(steps.length + 1);
        await page.getByRole('button', { name: 'Sign In' }).click();
        await page.waitForTimeout(400);
        steps.push({ n: steps.length + 1, actor: 'person', url: urlNow(), shot, ms: Date.now() - t0, at: Date.now() - started, action: { type: 'sign-in' }, why: 'Typed the email and password and pressed Sign In.', result: 'Site asked for a one-time code.' });
      } else if (await code.count()) {
        await code.fill(PAYROLL_CODE);
        const shot = await shoot(steps.length + 1);
        await page.getByRole('button', { name: 'Verify' }).click();
        await page.waitForTimeout(400);
        steps.push({ n: steps.length + 1, actor: 'person', url: urlNow(), shot, ms: Date.now() - t0, at: Date.now() - started, action: { type: 'code' }, why: 'Typed the 6-digit code from the text message and pressed Verify.', result: 'Signed in. Browser handed back to the agent.' });
        history.push('The person signed in and handed the browser back to you.');
        return true;
      } else return false;
    }
    return false;
  };

  for (let i = 0; i < MAX_STEPS && outcome === 'max-steps'; i++) {
    const n = steps.length + 1;
    let shot = '';
    const snapshot = await page.locator('body').ariaSnapshot({ mode: 'ai' });
    const prompt = [
      `Goal: ${lane.goal}`,
      `Today: ${lane.asof}`,
      `URL: ${urlNow()}`,
      history.length ? `So far:\n${history.map((h, k) => `${k + 1}. ${h}`).join('\n')}` : 'So far: nothing yet.',
      `Page:\n${snapshot}`,
    ].join('\n\n');
    const t0 = Date.now();
    let reply;
    try {
      reply = await askAgent(prompt);
    } catch (e) {
      shot = await shoot(n);
      steps.push({ n, actor: 'harness', url: urlNow(), shot, ms: Date.now() - t0, at: Date.now() - started, action: { type: 'error' }, why: '', result: `Agent call failed: ${(e as Error).message.slice(0, 200)}` });
      outcome = 'error';
      break;
    }
    model = reply.model;
    const a: AgentAction = reply.action;
    // Screenshot with the chosen element outlined, so the replay shows what the agent picked.
    const mark = a.ref ? page.locator(`aria-ref=${a.ref}`) : null;
    if (mark) await mark.evaluate((el) => { (el as HTMLElement).style.outline = '3px solid #e8590c'; (el as HTMLElement).style.outlineOffset = '2px'; }).catch(() => {});
    shot = await shoot(n);
    if (mark) await mark.evaluate((el) => { (el as HTMLElement).style.outline = ''; (el as HTMLElement).style.outlineOffset = ''; }).catch(() => {});
    const step: StepRecord = { n, actor: 'agent', url: urlNow(), shot, ms: 0, modelMs: reply.ms, at: 0, action: { type: a.action, ref: a.ref, value: a.value, retryOn: a.retry_on }, why: a.why, result: '' };
    const target = a.ref ? await targetDesc(page, a.ref) : null;
    if (target) step.target = target;

    try {
      if (a.action === 'fill') {
        const info = await fieldInfo(page, a.ref!);
        if (isGuardedField(info)) {
          counts.guardBlocks++;
          step.guard = `Refused: "${info.label || info.type}" is a password or code field. Turned into a hand-over.`;
          step.result = 'Your turn: the person signs in.';
          history.push(`You tried to type into a password/code field. The harness refused and handed over to the person.`);
          steps.push({ ...step, ms: Date.now() - t0, at: Date.now() - started });
          if (!(await personSignIn())) { outcome = 'handover'; break; }
          continue;
        }
        await page.locator(`aria-ref=${a.ref}`).fill(a.value ?? '');
        step.result = `Typed "${a.value}".`;
        history.push(`Typed "${a.value}" into ${target?.text || a.ref}.`);
      } else if (a.action === 'click' || a.action === 'download') {
        const href = target?.href ?? '';
        if (href && !href.startsWith('#') && !href.startsWith(`/sites/${lane.site}`) && !href.startsWith('/d/')) {
          counts.offSiteBlocked++;
          step.guard = `Refused: ${href} leaves this site.`;
          step.result = 'Blocked by the harness.';
          history.push(`You tried to open ${href}, which leaves the site. The harness blocked it.`);
        } else {
          pendingDownload = null;
          await page.locator(`aria-ref=${a.ref}`).click({ timeout: 5000 });
          await page.waitForTimeout(700);
          const dl = pendingDownload ? await (pendingDownload as Promise<{ path: string; name: string } | null>) : null;
          if (dl) {
            const { form } = await readFormFile(dl.path);
            const verdict = verify(form, expectationFor(lane.docId), contextFor(lane.docId, prior));
            step.download = { file: dl.name, verdict, form };
            const rej = verdict.outcome === 'reject';
            if (rej) counts.rejectedDownloads++;
            else {
              counts.acceptedDownloads++;
              accepted = { file: dl.name, verdict, form };
            }
            step.result = `Downloaded ${dl.name}. Verifier: ${verdict.headline}.`;
            history.push(
              `Clicked "${target?.text}"${target?.row ? ` in row "${target.row}"` : ''}. Downloaded ${dl.name}. Verifier ${rej ? 'REJECTED' : 'ACCEPTED'} it: ${verdict.headline}. Checks: ${verdict.checks.map((c) => `${c.label} ${c.status} (${c.detail})`).join('; ')}`,
            );
          } else {
            step.result = `Clicked "${target?.text || a.ref}". Now at ${urlNow()}.`;
            history.push(`Clicked "${target?.text || a.ref}". Now at ${urlNow()}.`);
          }
        }
      } else if (a.action === 'wait') {
        retryOn = a.retry_on;
        outcome = 'waiting';
        step.result = `Waiting. Retry on ${a.retry_on}.`;
      } else if (a.action === 'handover') {
        counts.handoverByAgent++;
        step.result = 'Your turn: the person signs in.';
        steps.push({ ...step, ms: Date.now() - t0, at: Date.now() - started });
        if (!(await personSignIn())) { outcome = 'handover'; break; }
        continue;
      } else if (a.action === 'done') {
        if (accepted) {
          outcome = 'fetched';
          step.result = `Finished. ${accepted.file} passed the verifier.`;
        } else {
          counts.doneRefused++;
          step.guard = 'Refused: no download has passed the verifier yet.';
          step.result = 'Not finished.';
          history.push('You said done, but no download has passed the verifier. The harness refused.');
        }
      } else if (a.action === 'give_up') {
        outcome = 'gave-up';
        step.result = 'Gave up.';
      }
    } catch (e) {
      step.result = `Action failed: ${(e as Error).message.split('\n')[0].slice(0, 160)}`;
      history.push(`Your action failed: ${step.result}`);
    }
    steps.push({ ...step, ms: Date.now() - t0, at: Date.now() - started });
  }

  await browser.close();
  const rec: RunRecord = {
    runId,
    lane: lane.id,
    site: lane.site,
    docId: lane.docId,
    asof: lane.asof,
    runIndex,
    goal: lane.goal,
    model,
    recordedAt: new Date().toISOString(),
    totalMs: Date.now() - started,
    outcome,
    retryOn,
    accepted,
    counts,
    steps,
  };
  mkdirSync(join(root, 'data', 'runs'), { recursive: true });
  writeFileSync(join(root, 'data', 'runs', `${runId}.json`), JSON.stringify(rec, null, 1) + '\n');
  return rec;
}

const laneId = arg('lane');
const runs = Number(arg('runs') ?? '1');
const from = Number(arg('from') ?? '1');
const lane = LANES.find((l) => l.id === laneId);
if (!lane) {
  console.error(`--lane one of: ${LANES.map((l) => l.id).join(', ')}`);
  process.exit(1);
}
const browserPath = process.env.CHROME_PATH;
for (let r = from; r < from + runs; r++) {
  const rec = await runOnce(lane, r, browserPath);
  console.log(`${rec.runId}: ${rec.outcome} in ${rec.steps.length} steps, ${Math.round(rec.totalMs / 1000)}s ${JSON.stringify(rec.counts)}`);
}
