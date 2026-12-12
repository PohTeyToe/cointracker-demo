// Node side of PDF reading. Same linesFromPdf + parseForm as the page.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { linesFromPdf } from '../src/verifier/pdfText';
import { parseForm, type ParsedForm } from '../src/verifier/parse';

const fontsDir =
  join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), 'standard_fonts').replace(/\\/g, '/') + '/';

export async function readFormBytes(bytes: Uint8Array): Promise<{ lines: string[]; form: ParsedForm }> {
  const task = getDocument({ data: bytes, standardFontDataUrl: fontsDir });
  try {
    const lines = await linesFromPdf(await task.promise);
    return { lines, form: parseForm(lines) };
  } finally {
    await task.destroy();
  }
}

export const readFormFile = (path: string) => readFormBytes(new Uint8Array(readFileSync(path)));
