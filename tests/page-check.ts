// Clicks the whole page the way a visitor would, at desktop and phone width, and fails on any
// console error, horizontal overflow, or a step that doesn't happen.
//   npm run build && npx vite preview --port 11000   (in another terminal)
//   npx tsx tests/page-check.ts [baseUrl]
import { chromium, type Page } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:11000';

async function flow(page: Page) {
  const card = (name: string) => page.locator(`[aria-label="Approval card: ${name}"]`);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Run the checklist' }).click();
  await page.getByRole('button', { name: 'I signed in' }).click({ timeout: 20000 });
  // Stepping back by hand pauses playback, so the step on screen holds still.
  const stepN = page.locator('.step-n');
  await page.waitForFunction(() => /^Step [3-6]/.test(document.querySelector('.step-n')?.textContent ?? ''), null, { timeout: 20000 });
  await page.locator('.step-nav').getByRole('button', { name: 'Back' }).click();
  const held = await stepN.textContent();
  await page.waitForTimeout(3000);
  if ((await stepN.textContent()) !== held) throw new Error(`Back did not hold: ${held} became ${await stepN.textContent()}`);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForFunction(() => document.querySelector('.hint')?.textContent?.startsWith('Approve or decline'), null, { timeout: 30000 });
  for (const n of ['W-2 from your employer', 'Form 1098 from your lender', '1099-DA from your crypto exchange'])
    await card(n).getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: /Feb 16, 2027/ }).click();
  await page.getByRole('button', { name: 'Run on Feb 16' }).click();
  await card('1099-B from your brokerage').getByRole('button', { name: 'Approve', exact: true }).click({ timeout: 20000 });
  // Four approvals are not enough: the exchange basis is still open until the CPA settles it.
  if (await page.getByRole('button', { name: /Mar 3, 2027/ }).isEnabled()) throw new Error('Mar 3 opened before the basis was settled');
  await page.getByRole('button', { name: 'Approve and send' }).click();
  await page.getByRole('button', { name: 'Records received: mark basis settled' }).click();
  await page.locator('.row-return .chip', { hasText: 'Prepared' }).waitFor();
  await page.getByRole('button', { name: /Mar 3, 2027/ }).click();
  await page.getByRole('button', { name: 'Run on Mar 3' }).click();
  await page.getByRole('button', { name: 'Approve the swap' }).click({ timeout: 20000 });
  await page.locator('.row-return .chip', { hasText: 'Stale' }).waitFor();
  // Replaying an older recording must not undo the Vault: the return stays Stale.
  await page.getByRole('button', { name: /Jan 20, 2027/ }).click();
  await page.locator('.row-return .chip', { hasText: 'Stale' }).waitFor();
  await page.getByRole('button', { name: /Last year's 1098/ }).click();
  await page.locator('.breakit-out .verdict', { hasText: 'tax year' }).waitFor();
  await page.getByRole('button', { name: /no CORRECTED mark/ }).click();
  await page.locator('.breakit-out .verdict', { hasText: 'no CORRECTED mark' }).waitFor();
  for (const site of ['payroll', 'brokerage', 'lender', 'exchange']) {
    await page.goto(`${BASE}/sites/${site}`);
    await page.locator('.mock-banner').waitFor();
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
let failed = false;
for (const vp of [{ width: 1360, height: 900 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await flow(page);
    await page.goto(BASE);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 0) errors.push(`horizontal overflow of ${overflow}px`);
  } catch (e) {
    errors.push((e as Error).message.split('\n')[0]);
  }
  console.log(`${vp.width}px: ${errors.length ? 'FAIL ' + errors.join(' | ') : 'ok'}`);
  failed ||= errors.length > 0;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
