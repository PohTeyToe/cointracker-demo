// Regression test for the 2026-12-13 Codex read: two forms merged into one PDF.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { readFormBytes, readFormFile } from '../../harness/pdf';
import { verify } from './verify';
import { expectationFor } from './household';

async function merge(...files: string[]) {
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await PDFDocument.load(readFileSync(f));
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  }
  return new Uint8Array(await out.save());
}

describe("one person's W-2 followed by someone else's, in one file", () => {
  it('is rejected instead of passing with the second person’s amounts', async () => {
    const { form } = await readFormBytes(await merge('public/files/w2-2026.pdf', 'public/files/w2-2026-other-person.pdf'));
    const v = verify(form, expectationFor('w2'));
    expect(v.outcome).toBe('reject');
    expect(v.checks.find((c) => c.id === 'single')?.status).toBe('fail');
    expect(v.headline).toMatch(/more than one form/);
  });
  it('the same W-2 twice is still one form', async () => {
    const { form } = await readFormBytes(await merge('public/files/w2-2026.pdf', 'public/files/w2-2026.pdf'));
    expect(verify(form, expectationFor('w2')).outcome).toBe('accept');
  });
  it('a single W-2 still passes', async () => {
    const { form } = await readFormFile('public/files/w2-2026.pdf');
    expect(verify(form, expectationFor('w2')).outcome).toBe('accept');
  });
});
