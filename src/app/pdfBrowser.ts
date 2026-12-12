// Browser side of PDF reading: pdf.js in a worker, then the same linesFromPdf + parseForm as the harness.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { linesFromPdf } from '../verifier/pdfText';
import { parseForm, type ParsedForm } from '../verifier/parse';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPdf(bytes: ArrayBuffer): Promise<{ lines: string[]; form: ParsedForm }> {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const lines = await linesFromPdf(await task.promise);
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
