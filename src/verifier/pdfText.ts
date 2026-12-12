// Reads the text of every page of a PDF, the same way in the harness (Node) and the page (browser).
import { groupLines, type TextItemLike } from './lines';

export const MAX_PAGES = 50;

type PdfLike = {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
};

export async function linesFromPdf(pdf: PdfLike): Promise<string[]> {
  if (pdf.numPages > MAX_PAGES)
    throw new Error(`This PDF has ${pdf.numPages} pages. The checker reads up to ${MAX_PAGES}; tax statements are far shorter.`);
  const lines: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    lines.push(...groupLines(tc.items.filter((it) => typeof it === 'object' && it !== null && 'str' in it) as TextItemLike[]));
  }
  return lines;
}
