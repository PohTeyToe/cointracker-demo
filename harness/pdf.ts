// Node side of PDF reading. Same groupLines + parseForm as the page.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const fontsDir =
  join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), 'standard_fonts').replace(/\\/g, '/') + '/';
import { groupLines, type TextItemLike } from '../src/verifier/lines';
import { parseForm, type ParsedForm } from '../src/verifier/parse';

export async function pdfLines(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes, standardFontDataUrl: fontsDir });
  const pdf = await task.promise;
  const lines: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    lines.push(...groupLines(tc.items.filter((it) => 'str' in it) as TextItemLike[]));
  }
  await task.destroy();
  return lines;
}

export async function readFormFile(path: string): Promise<{ lines: string[]; form: ParsedForm }> {
  const lines = await pdfLines(new Uint8Array(readFileSync(path)));
  return { lines, form: parseForm(lines) };
}
