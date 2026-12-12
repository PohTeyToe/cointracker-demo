// Browser side of PDF reading: pdf.js in a worker, then the same groupLines + parseForm as the harness.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { groupLines, type TextItemLike } from '../verifier/lines';
import { parseForm, type ParsedForm } from '../verifier/parse';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPdf(bytes: ArrayBuffer): Promise<{ lines: string[]; form: ParsedForm }> {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdf = await task.promise;
    const lines: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 5); i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      lines.push(...groupLines(tc.items.filter((it) => 'str' in it) as TextItemLike[]));
    }
    return { lines, form: parseForm(lines) };
  } finally {
    await task.destroy();
  }
}

export async function readPdfUrl(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  return readPdf(await res.arrayBuffer());
}
