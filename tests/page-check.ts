// Clicks the whole page the way a visitor would, at desktop and phone width, and fails on any
// console error, horizontal overflow, or a step that doesn't happen.
//   npm run build && npx vite preview --port 11000   (in another terminal)
//   npx tsx tests/page-check.ts [baseUrl] [screenshotDir]
import { chromium, type Page } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:11000';
const SHOTS = process.argv[3];

const step = (page: Page) => page.locator('.frame-body').getAttribute('data-step');

async function flow(page: Page, tag: string) {
  const card = (name: string) => page.locator(`[aria-label="Approval card: ${name}"]`);
  const shot = (name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` }) : null);
  await page.goto(BASE);
  // The run plays on load: the payroll lane reaches the hand-over by itself.
  await page.getByRole('button', { name: 'I signed in' }).waitFor({ timeout: 8000 });
  await shot('01-your-turn');
  if (tag === '1440') {
    // Waiting works too: the page hands back after a few seconds, as the harness did, and playback carries on.
    await page.waitForFunction(() => Number(document.querySelector('.frame-body')?.getAttribute('data-step')) >= 3, null, { timeout: 15000 });
  } else {
    await page.waitForTimeout(2500); // past one tick, so a stalled timer would show
    await page.getByRole('button', { name: 'I signed in' }).click();
  }
  // Stepping back by hand pauses playback, so the step on screen holds still.
  await page.waitForFunction(() => Number(document.querySelector('.frame-body')?.getAttribute('data-step')) >= 4, null, { timeout: 20000 });
  await page.getByRole('button', { name: 'Back one step' }).click();
  const held = await step(page);
  await page.waitForTimeout(3000);
  if ((await step(page)) !== held) throw new Error(`Back did not hold: step ${held} became ${await step(page)}`);
  // Stepping by hand to the end of the payroll site, Play carries on to the next site.
  while (Number(await step(page)) < 6) await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.locator('.frame-body:not([data-lane="payroll"])').waitFor({ timeout: 10000 });
  await page.locator('.nino-hint', { hasText: 'Approve the checked files' }).waitFor({ timeout: 40000 });
  await shot('02-jan-done');
  // Replay at the end starts the whole date again from the first site, and the Vault is untouched.
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await page.locator('.frame-body[data-lane="payroll"]').waitFor();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const checked = await page.locator('.nino-row.is-check').count();
  if (checked !== 3) throw new Error(`replay changed the checklist: ${checked} rows wait for a yes, expected 3`);
  // The lender toggle swaps in the harder page, where the verifier rejects last year's 1098.
  await page.getByRole('button', { name: 'Dates hidden' }).click();
  await page.locator('.caption-v', { hasText: 'tax year is 2025' }).waitFor({ timeout: 15000 });
  await shot('03-lender-rejected');
  await page.getByRole('button', { name: 'Dates shown' }).click();
  for (const n of ['W-2 from your employer', 'Form 1098 from your lender', '1099-DA from your crypto exchange'])
    await card(n).getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: /^Feb 16/ }).click();
  await card('1099-B from your brokerage').getByRole('button', { name: 'Approve', exact: true }).click({ timeout: 20000 });
  // Four approvals are not enough: the exchange basis is still open until the CPA settles it.
  if (await page.getByRole('button', { name: /^Mar 3/ }).isEnabled()) throw new Error('Mar 3 opened before the basis was settled');
  await page.getByRole('button', { name: 'Approve and send' }).click();
  await page.getByRole('button', { name: 'Records received: mark basis settled' }).click();
  await page.locator('.nino-ret .ret', { hasText: 'Prepared' }).waitFor();
  await page.getByRole('button', { name: /^Mar 3/ }).click();
  await page.getByRole('button', { name: 'Approve the swap' }).click({ timeout: 20000 });
  await page.locator('.nino-ret .ret', { hasText: 'Stale' }).waitFor();
  // Replaying an older recording must not undo the Vault: the return stays Stale.
  await page.getByRole('button', { name: /^Jan 20/ }).click();
  await page.locator('.nino-ret .ret', { hasText: 'Stale' }).waitFor();
  await page.locator('.nino-count', { hasText: '6 of 6' }).waitFor();
  // The own-input path: one click from the first screen runs a sample, then two different files of our own.
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'Check a sample PDF yourself' }).click();
  await page.locator('.breakit-out .verdict', { hasText: 'tax year' }).waitFor();
  await shot('04-sample-checked');
  await page.locator('.breakit-out summary').click();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) throw new Error(`the PDF text panel widens the page by ${wide}px`);
  await page.getByRole('button', { name: /no CORRECTED mark/ }).click();
  await page.locator('.breakit-out .verdict', { hasText: 'no CORRECTED mark' }).waitFor();
  const own = page.locator('.drop input[type=file]');
  // The form type in the file picks the row, whatever the menu says.
  await own.setInputFiles('public/files/w2-2026.pdf');
  await page.locator('.breakit-out .verdict', { hasText: 'All checks passed' }).waitFor();
  await own.setInputFiles('public/files/1099da-2026.pdf');
  await page.locator('.breakit-out .verdict', { hasText: 'Basis gap goes to the CPA' }).waitFor();
  await own.setInputFiles('public/files/w2-2026-other-person.pdf');
  await page.locator('.breakit-out .verdict.v-reject').waitFor();
  // Changing the menu re-checks the same file against the row picked.
  await page.locator('.own select').selectOption('1098');
  await page.locator('.breakit-out .muted', { hasText: 'w2-2026-other-person.pdf, checked as "Form 1098' }).waitFor();
  await shot('05-own-file');
  for (const site of ['payroll', 'brokerage', 'lender', 'exchange']) {
    await page.goto(`${BASE}/sites/${site}`);
    await page.locator('.mock-banner').waitFor();
  }
}

// Reduced motion: nothing plays until the visitor presses Play.
async function still(page: Page) {
  await page.goto(BASE);
  await page.waitForTimeout(2500);
  if ((await step(page)) !== '0') throw new Error('played on load under reduced motion');
  await page.getByRole('button', { name: /Play the Jan 20 run/ }).click();
  await page.locator('.frame-body[data-step="1"]').waitFor();
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
let failed = false;
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const reduced of [false, true]) {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      if (reduced) await still(page);
      else {
        await flow(page, String(vp.width));
        await page.goto(BASE);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (overflow > 0) errors.push(`horizontal overflow of ${overflow}px`);
      }
    } catch (e) {
      errors.push((e as Error).message.split('\n')[0]);
    }
    console.log(`${vp.width}px${reduced ? ' reduced motion' : ''}: ${errors.length ? 'FAIL ' + errors.join(' | ') : 'ok'}`);
    failed ||= errors.length > 0;
    await ctx.close();
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
